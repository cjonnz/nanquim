import JSZip from 'jszip';
import { auth } from './firebase';
import { yomiFirestore } from './yomiFirestore';
import { Chapter, ChapterAccessTier, ChapterPage, ProcessingUploadJob, Series } from '../types';

const MAX_UPLOAD_BYTES = 180 * 1024 * 1024;
const MAX_PAGES_PER_CHAPTER = 300;
const IMAGE_EXT_REGEX = /\.(png|jpe?g|webp)$/i;

export interface UploadProgressCallback {
  (job: ProcessingUploadJob): void;
}

const naturalCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

async function convertImageBlobToWebp(
  sourceBlob: Blob,
  quality = 0.88,
): Promise<{ blob: Blob; width: number; height: number }> {
  const objectUrl = URL.createObjectURL(sourceBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Não foi possível decodificar uma das imagens.'));
      el.src = objectUrl;
    });

    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { blob: sourceBlob, width, height };
    }
    ctx.drawImage(img, 0, 0, width, height);

    const converted = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b) {
            resolve(b);
            return;
          }
          canvas.toBlob(
            (fallback) => {
              if (fallback) resolve(fallback);
              else reject(new Error('Falha ao otimizar imagem da página.'));
            },
            'image/jpeg',
            quality,
          );
        },
        'image/webp',
        quality,
      );
    });

    canvas.width = 0;
    canvas.height = 0;
    return { blob: converted, width, height };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

interface ExtractedPageInput {
  name: string;
  getBlob: () => Promise<Blob>;
}

async function collectPagesFromZip(file: File): Promise<ExtractedPageInput[]> {
  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);

  const entries = Object.values(zip.files).filter((entry) => {
    if (entry.dir) return false;
    const clean = entry.name.split('/').pop() || '';
    if (clean.startsWith('.') || entry.name.includes('__MACOSX')) return false;
    return IMAGE_EXT_REGEX.test(clean);
  });

  entries.sort((a, b) => naturalCollator.compare(a.name, b.name));

  return entries.map((entry) => ({
    name: entry.name,
    getBlob: async () => {
      const raw = await entry.async('blob');
      const lower = entry.name.toLowerCase();
      const mime = lower.endsWith('.png')
        ? 'image/png'
        : lower.endsWith('.webp')
          ? 'image/webp'
          : 'image/jpeg';
      return raw.type ? raw : new Blob([raw], { type: mime });
    },
  }));
}

function collectPagesFromFiles(files: File[]): ExtractedPageInput[] {
  const valid = files.filter(
    (f) =>
      f.type.startsWith('image/') ||
      IMAGE_EXT_REGEX.test(f.name.toLowerCase()),
  );
  valid.sort((a, b) => naturalCollator.compare(a.name, b.name));
  return valid.map((f) => ({
    name: f.name,
    getBlob: async () => f,
  }));
}

export async function processAndUploadChapterBatch(params: {
  sourceType: 'ZIP' | 'IMAGES';
  zipFile?: File;
  imageFiles?: File[];
  series: Series;
  chapterNumber: number;
  chapterTitle: string;
  volume?: number;
  published: boolean;
  accessTier?: ChapterAccessTier;
  signal?: AbortSignal;
  onProgress?: UploadProgressCallback;
}): Promise<{ chapter: Chapter; pages: ChapterPage[]; job: ProcessingUploadJob }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Autenticação verificada obrigatória para enviar capítulos.');
  }

  const {
    sourceType,
    zipFile,
    imageFiles,
    series,
    chapterNumber,
    chapterTitle,
    volume,
    published,
    accessTier = 'FREE',
    signal,
    onProgress,
  } = params;

  const displayName =
    sourceType === 'ZIP'
      ? zipFile?.name || 'capitulo.zip'
      : `${imageFiles?.length || 0} imagem(ns)`;
  const totalBytes =
    sourceType === 'ZIP'
      ? zipFile?.size || 0
      : (imageFiles || []).reduce((sum, f) => sum + f.size, 0);

  if (totalBytes <= 0 || totalBytes > MAX_UPLOAD_BYTES) {
    throw new Error('O envio deve ter entre 1 byte e 180 MB.');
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
    file_name: displayName,
    file_size_bytes: totalBytes,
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

    const extracted =
      sourceType === 'ZIP'
        ? await collectPagesFromZip(zipFile!)
        : collectPagesFromFiles(imageFiles || []);

    if (extracted.length === 0) {
      throw new Error(
        sourceType === 'ZIP'
          ? 'Nenhuma imagem PNG, JPG ou WebP encontrada dentro do ZIP/CBZ.'
          : 'Selecione ao menos uma imagem PNG, JPG ou WebP.',
      );
    }
    if (extracted.length > MAX_PAGES_PER_CHAPTER) {
      throw new Error(
        `Número de páginas inválido (${extracted.length}). O limite por capítulo é de ${MAX_PAGES_PER_CHAPTER} páginas.`,
      );
    }

    await emitProgress({ stage: 'EXTRACTING', total_pages: extracted.length }, true);

    const pages: ChapterPage[] = [];

    for (let idx = 0; idx < extracted.length; idx++) {
      if (signal?.aborted) throw new Error('CANCELLED');

      const pageNum = idx + 1;
      const rawBlob = await extracted[idx].getBlob();
      const { blob, width, height } = await convertImageBlobToWebp(rawBlob, 0.88);

      await emitProgress({ stage: 'UPLOADING', processed_pages: pageNum - 1 });

      const uploaded = await yomiFirestore.uploadChapterPageBlob(
        series.id,
        chapterId,
        pageNum,
        blob,
      );
      uploadedPaths.push(uploaded.storagePath);
      pages.push({
        page_number: pageNum,
        image_url: uploaded.imageUrl,
        storage_path: uploaded.storagePath,
        width,
        height,
      });

      await emitProgress({ processed_pages: pageNum });
    }

    if (pages.length !== extracted.length) {
      throw new Error(
        `Processamento incompleto (${pages.length}/${extracted.length} páginas). O capítulo não foi publicado.`,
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
      pdf_file_name: displayName,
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
      action: sourceType === 'ZIP' ? 'CHAPTER_ZIP_UPLOAD' : 'CHAPTER_IMAGES_UPLOAD',
      targetType: 'CHAPTER',
      targetId: chapterId,
      result: 'SUCCESS',
      details: `${series.title} Cap. ${chapterNumber} (${pages.length} páginas) enviado via ${sourceType}`,
    });

    await emitProgress({ stage: 'COMPLETED', processed_pages: extracted.length }, true);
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
        : 'Erro desconhecido ao enviar capítulo.';
    await emitProgress(
      {
        stage: cancelled ? 'CANCELLED' : 'FAILED',
        error_message: message,
      },
      true,
    );
    await yomiFirestore.appendAuditLog({
      action: cancelled ? 'CHAPTER_BATCH_CANCELLED' : 'CHAPTER_BATCH_FAILED',
      targetType: 'CHAPTER',
      targetId: chapterId,
      result: 'FAILURE',
      details: `${series.title} Cap. ${chapterNumber} (${displayName}): ${message}`,
    });
    throw new Error(message);
  }
}
