import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { auth } from './firebase';
import { yomiFirestore } from './yomiFirestore';
import { Chapter, ChapterAccessTier, ChapterPage, ProcessingUploadJob, Series } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const MAX_PDF_BYTES = 150 * 1024 * 1024;

export interface PdfUploadProgressCallback {
  (job: ProcessingUploadJob): void;
}

function canvasToBlob(canvas: HTMLCanvasElement, quality = 0.86): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        canvas.toBlob(
          (fallback) => {
            if (fallback) resolve(fallback);
            else reject(new Error('Falha ao converter página do PDF em imagem.'));
          },
          'image/jpeg',
          quality,
        );
      },
      'image/webp',
      quality,
    );
  });
}

export async function processAndUploadChapterPdf(params: {
  file: File;
  series: Series;
  chapterNumber: number;
  chapterTitle: string;
  volume?: number;
  published: boolean;
  accessTier?: ChapterAccessTier;
  signal?: AbortSignal;
  onProgress?: PdfUploadProgressCallback;
}): Promise<{ chapter: Chapter; pages: ChapterPage[]; job: ProcessingUploadJob }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Autenticação verificada obrigatória para enviar capítulos.');
  }

  const { file, series, chapterNumber, chapterTitle, volume, published, accessTier = 'FREE', signal, onProgress } = params;
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdf) {
    throw new Error('Arquivo inválido. Selecione um documento PDF válido.');
  }
  if (file.size === 0 || file.size > MAX_PDF_BYTES) {
    throw new Error('O PDF deve ter entre 1 byte e 150 MB.');
  }

  const chapterId = `chap_${series.id}_${String(chapterNumber).replace('.', '_')}_${Date.now()}`;
  const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const createdAt = new Date().toISOString();

  let job: ProcessingUploadJob = {
    id: jobId,
    series_id: series.id,
    series_title: series.title,
    chapter_id: chapterId,
    chapter_number: chapterNumber,
    file_name: file.name,
    file_size_bytes: file.size,
    total_pages: 0,
    processed_pages: 0,
    stage: 'VALIDATING',
    created_by: user.uid,
    created_at: createdAt,
    updated_at: createdAt,
  };

  const emitProgress = async (patch: Partial<ProcessingUploadJob>, persist = false) => {
    job = { ...job, ...patch, updated_at: new Date().toISOString() };
    onProgress?.(job);
    if (persist) {
      await yomiFirestore.upsertProcessingUpload(job).catch(() => {});
    }
  };

  const uploadedPaths: string[] = [];
  await emitProgress({ stage: 'VALIDATING' }, true);

  try {
    if (signal?.aborted) throw new Error('CANCELLED');

    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdfDoc = await loadingTask.promise;
    const totalPages = pdfDoc.numPages;

    if (totalPages <= 0 || totalPages > 300) {
      throw new Error(`Número de páginas inválido (${totalPages}). O limite por capítulo é de 300 páginas.`);
    }

    await emitProgress({ stage: 'EXTRACTING', total_pages: totalPages }, true);

    const pages: ChapterPage[] = [];

    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      if (signal?.aborted) throw new Error('CANCELLED');

      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1.65 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);

      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Contexto 2D indisponível para renderizar o PDF.');

      await page.render({ canvasContext: ctx, viewport }).promise;
      const blob = await canvasToBlob(canvas, 0.86);

      await emitProgress({ stage: 'UPLOADING', processed_pages: pageNum - 1 });

      const uploaded = await yomiFirestore.uploadChapterPageBlob(series.id, chapterId, pageNum, blob);
      uploadedPaths.push(uploaded.storagePath);
      pages.push({
        page_number: pageNum,
        image_url: uploaded.imageUrl,
        storage_path: uploaded.storagePath,
        width: canvas.width,
        height: canvas.height,
      });

      canvas.width = 0;
      canvas.height = 0;
      await emitProgress({ processed_pages: pageNum });
    }

    if (pages.length !== totalPages || pages.length === 0) {
      throw new Error(
        `Processamento incompleto (${pages.length}/${totalPages} páginas). O capítulo não foi publicado para evitar conteúdo parcial.`,
      );
    }

    const chapter: Chapter = {
      id: chapterId,
      series_id: series.id,
      number: chapterNumber,
      title: chapterTitle.trim() || `Capítulo ${chapterNumber}`,
      ...(volume !== undefined && Number.isFinite(volume) && volume >= 0 ? { volume } : {}),
      pages_count: pages.length,
      published,
      access_tier: accessTier,
      pdf_file_name: file.name,
      storage_folder: `series/${series.id}/chapters/${chapterId}/pages`,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    await yomiFirestore.saveChapterPages(chapterId, series.id, published, pages, accessTier);
    await yomiFirestore.upsertChapter(chapter);

    const existingChapters = await yomiFirestore.listChaptersBySeries(series.id, true);
    await yomiFirestore.upsertSeries({
      ...series,
      chapters_count: existingChapters.length,
      updated_at: new Date().toISOString(),
    });

    await yomiFirestore.appendAuditLog({
      action: 'CHAPTER_PDF_UPLOAD',
      targetType: 'CHAPTER',
      targetId: chapterId,
      result: 'SUCCESS',
      details: `${series.title} Cap. ${chapterNumber} (${pages.length} páginas) processado via PDF.js`,
    });

    await emitProgress({ stage: 'COMPLETED', processed_pages: totalPages }, true);
    return { chapter, pages, job };
  } catch (err: unknown) {
    if (uploadedPaths.length > 0) {
      await Promise.allSettled(uploadedPaths.map((p) => yomiFirestore.deleteStoragePath(p)));
    }
    const cancelled = signal?.aborted || (err instanceof Error && err.message === 'CANCELLED');
    const message = cancelled
      ? 'Envio cancelado pelo editor.'
      : err instanceof Error
      ? err.message
      : 'Erro desconhecido ao processar PDF.';
    await emitProgress(
      {
        stage: cancelled ? 'CANCELLED' : 'FAILED',
        error_message: message,
      },
      true,
    );
    await yomiFirestore.appendAuditLog({
      action: cancelled ? 'CHAPTER_PDF_CANCELLED' : 'CHAPTER_PDF_FAILED',
      targetType: 'CHAPTER',
      targetId: chapterId,
      result: 'FAILURE',
      details: `${series.title} Cap. ${chapterNumber} (${file.name}): ${message}`,
    });
    throw new Error(message);
  }
}
