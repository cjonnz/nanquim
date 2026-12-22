import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileArchive,
  FileText,
  Images,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  Chapter,
  ChapterAccessTier,
  ProcessingUploadJob,
  Series,
  SeriesFormat,
  SeriesStatus,
} from '../../types';
import { SERIES_FORMATS, getFormatMeta, resolveSeriesFormat } from '../../utils/seriesFormat';
import { yomiFirestore } from '../../services/yomiFirestore';
import { yomiStorage } from '../../services/storage';
import { SHOWCASE_SERIES, isShowcaseId } from '../../data/showcaseCatalog';
import { processAndUploadChapterPdf } from '../../services/pdfProcessor';
import { processAndUploadChapterBatch } from '../../services/chapterUploadPipeline';
import { DeleteButton } from '../ui/DeleteButton';
import { toast } from '../ui/toaster';
import { AdminSectionHeader, EmptyState, StatusLabel } from './AdminShared';

const PAGE_SIZE = 10;

export const CatalogPanel: React.FC<{
  seriesList: Series[];
  canDelete: boolean;
  initialFormatFilter?: 'ALL' | SeriesFormat;
  onFormatFilterChange?: (fmt: 'ALL' | SeriesFormat) => void;
  onReload: () => Promise<void>;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
}> = ({
  seriesList,
  canDelete,
  initialFormatFilter = 'ALL',
  onFormatFilterChange,
  onReload,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
}) => {
  const [editingSeriesId, setEditingSeriesId] = useState<string | null>(null);
  const draftSeriesIdRef = useRef<string | null>(null);
  const draftUploadedUrlsRef = useRef<string[]>([]);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [author, setAuthor] = useState('');
  const [artist, setArtist] = useState('');
  const [synopsis, setSynopsis] = useState('');
  const [genresInput, setGenresInput] = useState('');
  const [format, setFormat] = useState<SeriesFormat>('MANGA');
  const [status, setStatus] = useState<SeriesStatus>('EM_LANCAMENTO');
  const [language, setLanguage] = useState('pt-BR');
  const [coverUrl, setCoverUrl] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [published, setPublished] = useState(true);
  const [savingSeries, setSavingSeries] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [showcaseVisible, setShowcaseVisible] = useState(() => yomiStorage.isShowcaseVisible());

  const [searchTerm, setSearchTerm] = useState('');
  const [formatFilter, setFormatFilter] = useState<'ALL' | SeriesFormat>(initialFormatFilter);
  const [statusFilter, setStatusFilter] = useState<'ALL' | SeriesStatus>('ALL');
  const [pubFilter, setPubFilter] = useState<'ALL' | 'PUBLISHED' | 'DRAFT'>('ALL');
  const [sortBy, setSortBy] = useState<'UPDATED' | 'TITLE' | 'CHAPTERS'>('UPDATED');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setFormatFilter(initialFormatFilter);
    setPage(1);
  }, [initialFormatFilter]);

  const selectFormatFilter = (next: 'ALL' | SeriesFormat) => {
    setFormatFilter(next);
    setPage(1);
    onFormatFilterChange?.(next);
  };

  const formatCounts = useMemo(() => {
    const counts: Record<'ALL' | SeriesFormat, number> = {
      ALL: seriesList.length,
      MANGA: 0,
      HQ: 0,
      MANHWA: 0,
    };
    seriesList.forEach((s) => {
      counts[resolveSeriesFormat(s)] += 1;
    });
    return counts;
  }, [seriesList]);

  const [selectedSeriesChapters, setSelectedSeriesChapters] = useState<{
    seriesId: string;
    chapters: Chapter[];
  } | null>(null);

  const resetForm = (discardDraftAssets = true) => {
    if (discardDraftAssets && !editingSeriesId && draftUploadedUrlsRef.current.length > 0) {
      const toDelete = draftUploadedUrlsRef.current.slice();
      void Promise.allSettled(toDelete.map((u) => yomiFirestore.deleteStorageByUrl(u)));
    }
    draftSeriesIdRef.current = null;
    draftUploadedUrlsRef.current = [];
    setEditingSeriesId(null);
    setTitle('');
    setSlug('');
    setAuthor('');
    setArtist('');
    setSynopsis('');
    setGenresInput('');
    setFormat('MANGA');
    setStatus('EM_LANCAMENTO');
    setLanguage('pt-BR');
    setCoverUrl('');
    setBannerUrl('');
    setPublished(true);
  };

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return seriesList
      .filter((s) => {
        if (formatFilter !== 'ALL' && resolveSeriesFormat(s) !== formatFilter) return false;
        if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
        if (pubFilter === 'PUBLISHED' && !s.published) return false;
        if (pubFilter === 'DRAFT' && s.published) return false;
        if (
          q &&
          !s.title.toLowerCase().includes(q) &&
          !s.author.toLowerCase().includes(q) &&
          !s.id.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'TITLE') return a.title.localeCompare(b.title);
        if (sortBy === 'CHAPTERS') return (b.chapters_count || 0) - (a.chapters_count || 0);
        return b.updated_at.localeCompare(a.updated_at);
      });
  }, [seriesList, searchTerm, formatFilter, statusFilter, pubFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const resolveTargetSeriesId = () => {
    if (editingSeriesId) return editingSeriesId;
    if (!draftSeriesIdRef.current) {
      draftSeriesIdRef.current = `ser_${Date.now()}`;
    }
    return draftSeriesIdRef.current;
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const targetId = resolveTargetSeriesId();
    setUploadingCover(true);
    try {
      const url = await yomiFirestore.uploadSeriesCover(targetId, file, coverUrl, 'cover');
      if (!editingSeriesId) draftUploadedUrlsRef.current.push(url);
      setCoverUrl(url);
      toast.success('Capa enviada para o Firebase Storage!');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao enviar capa.');
    } finally {
      setUploadingCover(false);
      e.target.value = '';
    }
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const targetId = resolveTargetSeriesId();
    setUploadingBanner(true);
    try {
      const url = await yomiFirestore.uploadSeriesCover(targetId, file, bannerUrl, 'banner');
      if (!editingSeriesId) draftUploadedUrlsRef.current.push(url);
      setBannerUrl(url);
      toast.success('Banner enviado para o Firebase Storage!');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao enviar banner.');
    } finally {
      setUploadingBanner(false);
      e.target.value = '';
    }
  };

  const handleSaveSeries = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSeries(true);
    const id = editingSeriesId || draftSeriesIdRef.current || `ser_${Date.now()}`;
    const existing = seriesList.find((s) => s.id === id);
    const normalizedSlug = slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    try {
      const saved = await yomiFirestore.upsertSeries({
        id,
        title: title.trim(),
        ...(normalizedSlug ? { slug: normalizedSlug } : {}),
        format,
        author: author.trim(),
        ...(artist.trim() ? { artist: artist.trim() } : {}),
        synopsis: synopsis.trim(),
        genres: genresInput
          .split(',')
          .map((g) => g.trim())
          .filter(Boolean)
          .slice(0, 10),
        status,
        language: language.trim() || 'pt-BR',
        cover_url: coverUrl.trim(),
        ...(bannerUrl.trim() ? { banner_url: bannerUrl.trim() } : {}),
        published,
        rating_avg: existing?.rating_avg || 0,
        rating_count: existing?.rating_count || 0,
        views_count: existing?.views_count || 0,
        chapters_count: existing?.chapters_count || 0,
        created_at: existing?.created_at || new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      yomiStorage.upsertSeriesLocal(saved);
      await yomiFirestore.appendAuditLog({
        action: existing ? 'SERIES_UPDATE' : 'SERIES_CREATE',
        targetType: 'SERIES',
        targetId: saved.id,
        result: 'SUCCESS',
        details: `${saved.title} [${getFormatMeta(format).label}] (${saved.published ? 'Publicada' : 'Rascunho'})`,
      });
      toast.success('Obra salva no Firestore!');
      resetForm(false);
      await onReload();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar obra.');
    } finally {
      setSavingSeries(false);
    }
  };

  const handleTogglePublish = async (s: Series) => {
    try {
      const next = { ...s, published: !s.published, updated_at: new Date().toISOString() };
      await yomiFirestore.upsertSeries(next);
      yomiStorage.upsertSeriesLocal(next);
      await yomiFirestore.appendAuditLog({
        action: next.published ? 'SERIES_PUBLISH' : 'SERIES_UNPUBLISH',
        targetType: 'SERIES',
        targetId: s.id,
        result: 'SUCCESS',
        details: `${s.title} marcada como ${next.published ? 'Publicada' : 'Rascunho'}`,
      });
      toast.success(next.published ? 'Obra publicada!' : 'Obra movida para rascunho.');
      await onReload();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao alterar publicação.');
    }
  };

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        title="Catálogo"
        subtitle="Gerencie obras, capítulos, capas, status editorial e visibilidade pública."
      />

      {/* Local Showcase Toggle Bar (zero Firestore writes) */}
      <div className="p-4 rounded-xl border border-[var(--color-gold)]/30 bg-[var(--color-surface-elevated)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[var(--color-text)]">
              Catálogo de demonstração ({SHOWCASE_SERIES.length} obras locais)
            </span>
            <StatusLabel
              label={showcaseVisible ? 'Visível' : 'Oculto'}
              variant={showcaseVisible ? 'ok' : 'warn'}
            />
          </div>
          <p className="text-[var(--color-text-muted)] leading-relaxed">
            Exibe 2 mangás, 2 HQs e 2 manhwas (21 capítulos) direto no navegador para testar leitura, filtros e comentários locais sem gravar nada no Firestore.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            const next = !showcaseVisible;
            yomiStorage.setShowcaseVisible(next);
            setShowcaseVisible(next);
            toast.info(
              next
                ? 'Obras de demonstração ativadas na vitrine local.'
                : 'Obras de demonstração ocultadas da vitrine local.',
            );
          }}
          className="px-3.5 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] hover:border-[var(--color-primary)] text-xs font-semibold text-[var(--color-text)] inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
        >
          {showcaseVisible ? <EyeOff size={13} /> : <Eye size={13} />}
          <span>{showcaseVisible ? 'Ocultar exemplos' : 'Mostrar exemplos'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveSeries}
          className="xl:col-span-4 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-5 space-y-3.5 h-fit"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-[var(--color-text)] flex items-center gap-2">
              <Plus size={16} className="text-[var(--color-primary)]" />
              {editingSeriesId ? 'Editar obra' : 'Nova obra'}
            </h3>
            {(editingSeriesId || title || coverUrl || bannerUrl) && (
              <button
                type="button"
                onClick={() => resetForm(true)}
                className="text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
              >
                Limpar
              </button>
            )}
          </div>

          <input
            type="text"
            required
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Título da obra"
            className="w-full text-xs px-3 py-2.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-[var(--color-text)]"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              maxLength={100}
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="Autor / Roteiro"
              className="w-full text-xs px-3 py-2.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-[var(--color-text)]"
            />
            <input
              type="text"
              maxLength={100}
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              placeholder="Arte / Estúdio (opcional)"
              className="w-full text-xs px-3 py-2.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-[var(--color-text)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              maxLength={140}
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="Slug opcional (ex: minha-obra)"
              className="w-full text-xs font-mono px-3 py-2.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-[var(--color-text)]"
            />
            <input
              type="text"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              placeholder="Idioma (pt-BR)"
              className="w-full text-xs px-3 py-2.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-[var(--color-text)]"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] font-mono uppercase tracking-wider text-[var(--color-text-muted)]">
              Tipo de Obra
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {SERIES_FORMATS.map((fmt) => {
                const active = format === fmt.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setFormat(fmt.id)}
                    className={`py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/18 text-[var(--color-text)]'
                        : 'border-[var(--color-border-strong)] bg-[var(--color-background)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                    }`}
                  >
                    {fmt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as SeriesStatus)}
              className="text-xs px-3 py-2.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-[var(--color-text)]"
            >
              <option value="EM_LANCAMENTO">Em Lançamento</option>
              <option value="FINALIZADO">Finalizado</option>
              <option value="HIATO">Hiato</option>
            </select>
            <input
              type="text"
              value={genresInput}
              onChange={(e) => setGenresInput(e.target.value)}
              placeholder="Gêneros (Ação, Drama)"
              className="w-full text-xs px-3 py-2.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-[var(--color-text)]"
            />
          </div>

          <textarea
            rows={3}
            required
            maxLength={2000}
            value={synopsis}
            onChange={(e) => setSynopsis(e.target.value)}
            placeholder="Sinopse editorial..."
            className="w-full text-xs p-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-[var(--color-text)] resize-none"
          />

          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-xs text-[var(--color-text)] cursor-pointer hover:border-[var(--color-primary)]">
                {uploadingCover ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Upload size={14} className="text-[var(--color-primary)]" />
                )}
                <span>{uploadingCover ? 'Enviando capa...' : 'Enviar capa'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleCoverUpload}
                  className="hidden"
                />
              </label>
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-xs text-[var(--color-text)] cursor-pointer hover:border-[var(--color-gold)]">
                {uploadingBanner ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Images size={14} className="text-[var(--color-gold)]" />
                )}
                <span>{uploadingBanner ? 'Enviando banner...' : 'Enviar banner'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleBannerUpload}
                  className="hidden"
                />
              </label>
            </div>
            {(coverUrl || bannerUrl) && (
              <div className="flex items-end gap-2">
                {coverUrl && (
                  <img
                    src={coverUrl}
                    alt="Prévia da capa"
                    className="w-16 h-24 object-cover rounded-lg border border-[var(--color-border-strong)]"
                  />
                )}
                {bannerUrl && (
                  <img
                    src={bannerUrl}
                    alt="Prévia do banner"
                    className="h-16 flex-1 object-cover rounded-lg border border-[var(--color-border-strong)]"
                  />
                )}
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 text-xs text-[var(--color-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={published}
              onChange={(e) => setPublished(e.target.checked)}
              className="accent-[var(--color-primary)]"
            />
            <span>Publicada no catálogo público</span>
          </label>

          <button
            type="submit"
            disabled={savingSeries || uploadingCover || uploadingBanner}
            className="w-full py-2.5 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            {savingSeries ? 'Salvando...' : editingSeriesId ? 'Atualizar obra' : 'Salvar obra'}
          </button>
        </form>

        <div className="xl:col-span-8 space-y-4">
          {/* Format quick filter tabs with live counts */}
          <div className="flex flex-wrap items-center gap-1.5">
            {([
              { id: 'ALL' as const, label: 'Todos', dot: 'var(--color-text-muted)' },
              ...SERIES_FORMATS.map((f) => ({
                id: f.id,
                label: f.plural,
                dot: getFormatMeta(f.id).dotColor,
              })),
            ]).map((tab) => {
              const active = formatFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => selectFormatFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-2 cursor-pointer transition-colors ${
                    active
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/16 text-[var(--color-text)] font-semibold'
                      : 'border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                  }`}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: tab.dot }}
                  />
                  <span>{tab.label}</span>
                  <span className="font-mono text-[10.5px] opacity-80 tabular-nums">
                    {formatCounts[tab.id]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[190px]">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPage(1);
                }}
                placeholder="Buscar por título, autor ou ID..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-xs text-[var(--color-text)]"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'ALL' | SeriesStatus);
                setPage(1);
              }}
              className="text-xs px-3 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text)]"
            >
              <option value="ALL">Todos os status</option>
              <option value="EM_LANCAMENTO">Em lançamento</option>
              <option value="FINALIZADO">Finalizado</option>
              <option value="HIATO">Hiato</option>
            </select>
            <select
              value={pubFilter}
              onChange={(e) => {
                setPubFilter(e.target.value as 'ALL' | 'PUBLISHED' | 'DRAFT');
                setPage(1);
              }}
              className="text-xs px-3 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text)]"
            >
              <option value="ALL">Todas visibilidades</option>
              <option value="PUBLISHED">Publicadas</option>
              <option value="DRAFT">Rascunhos</option>
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'UPDATED' | 'TITLE' | 'CHAPTERS')}
              className="text-xs px-3 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text)]"
            >
              <option value="UPDATED">Mais recentes</option>
              <option value="TITLE">Título (A–Z)</option>
              <option value="CHAPTERS">Mais capítulos</option>
            </select>
          </div>

          {paged.length === 0 ? (
            <EmptyState
              title="Nenhuma obra encontrada"
              description="Ajuste os filtros ou cadastre uma nova obra no formulário ao lado."
              icon={<BookOpen size={18} />}
            />
          ) : (
            <div className="space-y-3">
              {paged.map((s) => (
                <div
                  key={s.id}
                  className="p-4 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      {s.cover_url ? (
                        <img
                          src={s.cover_url}
                          alt={s.title}
                          className="w-11 h-16 rounded-md object-cover border border-[var(--color-border-strong)] shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-16 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-background)] shrink-0 flex items-center justify-center text-[var(--color-text-muted)]">
                          <BookOpen size={14} />
                        </div>
                      )}
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-display text-base font-semibold text-[var(--color-text)] truncate">
                            {s.title}
                          </h4>
                          <span
                            className={`px-1.5 py-0.5 rounded border font-mono text-[9.5px] font-semibold tracking-wider ${getFormatMeta(resolveSeriesFormat(s)).badgeClass}`}
                          >
                            {getFormatMeta(resolveSeriesFormat(s)).shortLabel}
                          </span>
                          <StatusLabel
                            label={
                              isShowcaseId(s.id)
                                ? 'Exemplo local'
                                : s.published
                                  ? 'Publicada'
                                  : 'Rascunho'
                            }
                            variant={isShowcaseId(s.id) ? 'accent' : s.published ? 'ok' : 'warn'}
                          />
                        </div>
                        <p className="text-xs text-[var(--color-text-muted)]">
                          {s.author} · {s.status.replace('_', ' ')} · {s.chapters_count || 0} cap.
                        </p>
                        <p className="font-mono text-[10px] text-[var(--color-text-muted)]/80">{s.id}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          window.location.hash = `#/series/${encodeURIComponent(s.id)}`;
                        }}
                        className="p-1.5 rounded-lg border border-[var(--color-border-strong)] text-[var(--color-text-muted)] hover:text-[var(--color-gold)] hover:border-[var(--color-gold)]/55 cursor-pointer"
                        title="Pré-visualizar na vitrine pública"
                      >
                        <ExternalLink size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (selectedSeriesChapters?.seriesId === s.id) {
                            setSelectedSeriesChapters(null);
                            return;
                          }
                          const chaps = isShowcaseId(s.id)
                            ? yomiStorage.getChaptersBySeries(s.id)
                            : await yomiFirestore.listChaptersBySeries(s.id, true);
                          setSelectedSeriesChapters({ seriesId: s.id, chapters: chaps });
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-[var(--color-border-strong)] text-xs text-[var(--color-text)] hover:border-[var(--color-manhwa)] cursor-pointer"
                      >
                        Capítulos
                      </button>
                      {!isShowcaseId(s.id) && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleTogglePublish(s)}
                            className="p-1.5 rounded-lg border border-[var(--color-border-strong)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
                            title={s.published ? 'Mover para rascunho' : 'Publicar'}
                          >
                            {s.published ? <EyeOff size={14} /> : <Eye size={14} />}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              draftSeriesIdRef.current = null;
                              draftUploadedUrlsRef.current = [];
                              setEditingSeriesId(s.id);
                              setTitle(s.title);
                              setSlug(s.slug || '');
                              setFormat(resolveSeriesFormat(s));
                              setAuthor(s.author);
                              setArtist(s.artist || '');
                              setSynopsis(s.synopsis);
                              setGenresInput(s.genres.join(', '));
                              setStatus(s.status);
                              setLanguage(s.language);
                              setCoverUrl(s.cover_url);
                              setBannerUrl(s.banner_url || '');
                              setPublished(s.published);
                            }}
                            className="p-1.5 rounded-lg border border-[var(--color-border-strong)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
                            title="Editar"
                          >
                            <Edit3 size={14} />
                          </button>
                          {canDelete && (
                            <DeleteButton
                              label="Excluir"
                              onConfirm={async () => {
                                try {
                                  await yomiFirestore.deleteSeries(s.id);
                                  yomiStorage.removeSeriesLocal(s.id);
                                  await onReload();
                                  toast.success('Obra removida.');
                                } catch (err: unknown) {
                                  toast.error(
                                    err instanceof Error ? err.message : 'Não foi possível excluir a obra.',
                                  );
                                }
                              }}
                            />
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {selectedSeriesChapters?.seriesId === s.id && (
                    <div className="pt-3 border-t border-[var(--color-border-strong)] space-y-2">
                      {selectedSeriesChapters.chapters.length === 0 ? (
                        <p className="text-xs text-[var(--color-text-muted)]">Nenhum capítulo enviado ainda.</p>
                      ) : (
                        selectedSeriesChapters.chapters.map((c) => (
                          <div
                            key={c.id}
                            className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[var(--color-background)] border border-[var(--color-border-strong)] px-3 py-2 rounded-lg"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-semibold text-[var(--color-text)]">
                                Cap. {c.number} — {c.title}
                              </span>
                              <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                                {c.pages_count} pág.
                              </span>
                              <StatusLabel
                                label={isShowcaseId(s.id) ? 'Exemplo' : c.published ? 'Publicado' : 'Rascunho'}
                                variant={isShowcaseId(s.id) ? 'accent' : c.published ? 'ok' : 'warn'}
                              />
                            </div>
                            <div className="flex items-center gap-1.5">
                              {isShowcaseId(s.id) ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    window.location.hash = `#/reader/${encodeURIComponent(s.id)}/${encodeURIComponent(c.id)}`;
                                  }}
                                  className="px-2.5 py-1 rounded border border-[var(--color-border-strong)] hover:border-[var(--color-gold)]/55 text-[11px] text-[var(--color-text)] cursor-pointer"
                                >
                                  Abrir no leitor
                                </button>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      if (!c.published && c.pages_count <= 0) {
                                        toast.error('Não é possível publicar capítulo sem páginas.');
                                        return;
                                      }
                                      const nextPublished = !c.published;
                                      await yomiFirestore.upsertChapter({
                                        ...c,
                                        published: nextPublished,
                                      });
                                      const existingPages = await yomiFirestore.getChapterPages(c.id);
                                      if (existingPages.length > 0) {
                                        await yomiFirestore.saveChapterPages(
                                          c.id,
                                          c.series_id,
                                          nextPublished,
                                          existingPages,
                                          c.access_tier === 'SUBSCRIBER' ? 'SUBSCRIBER' : 'FREE',
                                        );
                                      }
                                      const refreshed = await yomiFirestore.listChaptersBySeries(s.id, true);
                                      setSelectedSeriesChapters({ seriesId: s.id, chapters: refreshed });
                                      toast.success(nextPublished ? 'Capítulo publicado!' : 'Capítulo ocultado.');
                                    }}
                                    className="px-2 py-1 rounded border border-[var(--color-border-strong)] text-[11px] text-[var(--color-text)] cursor-pointer"
                                  >
                                    {c.published ? 'Ocultar' : 'Publicar'}
                                  </button>
                                  {canDelete && (
                                    <DeleteButton
                                      label="Excluir"
                                      onConfirm={async () => {
                                        await yomiFirestore.deleteChapter(c.id, s.id);
                                        const refreshed = await yomiFirestore.listChaptersBySeries(s.id, true);
                                        await yomiFirestore.upsertSeries({
                                          ...s,
                                          chapters_count: refreshed.length,
                                          updated_at: new Date().toISOString(),
                                        });
                                        await yomiFirestore.appendAuditLog({
                                          action: 'CHAPTER_DELETE',
                                          targetType: 'CHAPTER',
                                          targetId: c.id,
                                          result: 'SUCCESS',
                                          details: `Capítulo ${c.number} de ${s.title} removido do Firestore e Storage`,
                                        });
                                        setSelectedSeriesChapters({ seriesId: s.id, chapters: refreshed });
                                        await onReload();
                                        toast.success('Capítulo removido.');
                                      }}
                                    />
                                  )}
                                </>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)] pt-2">
              <span>
                Página {currentPage} de {totalPages} ({filtered.length} obras)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1 rounded-lg border border-[var(--color-border-strong)] disabled:opacity-40 cursor-pointer"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1 rounded-lg border border-[var(--color-border-strong)] disabled:opacity-40 cursor-pointer"
                >
                  Próxima
                </button>
              </div>
            </div>
          )}
          {hasMore && onLoadMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={loadingMore}
                onClick={onLoadMore}
                className="px-4 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] hover:border-[var(--color-primary)] text-xs font-mono text-[var(--color-text)] cursor-pointer disabled:opacity-50"
              >
                {loadingMore ? 'Carregando...' : 'Carregar mais obras'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const UploadsPanel: React.FC<{
  seriesList: Series[];
  uploadHistory: ProcessingUploadJob[];
  canDelete: boolean;
  onReload: () => Promise<void>;
}> = ({ seriesList, uploadHistory, canDelete, onReload }) => {
  const [uploadSeriesId, setUploadSeriesId] = useState(seriesList[0]?.id || '');
  const [sourceMode, setSourceMode] = useState<'PDF' | 'ZIP' | 'IMAGES'>('PDF');
  const [uploadChapterNum, setUploadChapterNum] = useState('1');
  const [uploadChapterVolume, setUploadChapterVolume] = useState('');
  const [uploadChapterTitle, setUploadChapterTitle] = useState('');
  const [uploadPublished, setUploadPublished] = useState(false);
  const [uploadAccessTier, setUploadAccessTier] = useState<ChapterAccessTier>('FREE');
  const [selectedPdfFile, setSelectedPdfFile] = useState<File | null>(null);
  const [selectedZipFile, setSelectedZipFile] = useState<File | null>(null);
  const [selectedImageFiles, setSelectedImageFiles] = useState<File[]>([]);
  const [activeJob, setActiveJob] = useState<ProcessingUploadJob | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [rightTab, setRightTab] = useState<'CHAPTERS' | 'HISTORY'>('CHAPTERS');
  const [stageFilter, setStageFilter] = useState<'ALL' | ProcessingUploadJob['stage']>('ALL');

  // Chapter manager state
  const [managedChapters, setManagedChapters] = useState<Chapter[]>([]);
  const [loadingChapters, setLoadingChapters] = useState(false);
  const [editingChapterId, setEditingChapterId] = useState<string | null>(null);
  const [editChapNumber, setEditChapNumber] = useState('');
  const [editChapVolume, setEditChapVolume] = useState('');
  const [editChapTitle, setEditChapTitle] = useState('');
  const [editChapAccessTier, setEditChapAccessTier] = useState<ChapterAccessTier>('FREE');
  const [savingChapId, setSavingChapId] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const activeSeriesId = uploadSeriesId || seriesList[0]?.id || '';

  const loadManagedChapters = useCallback(async (sid: string) => {
    if (!sid) {
      setManagedChapters([]);
      return;
    }
    setLoadingChapters(true);
    try {
      const list = await yomiFirestore.listChaptersBySeries(sid, true);
      setManagedChapters(list.slice().sort((a, b) => a.number - b.number));
    } catch {
      setManagedChapters([]);
    } finally {
      setLoadingChapters(false);
    }
  }, []);

  useEffect(() => {
    void loadManagedChapters(activeSeriesId);
  }, [activeSeriesId, loadManagedChapters]);

  const filteredJobs = useMemo(
    () =>
      stageFilter === 'ALL'
        ? uploadHistory
        : uploadHistory.filter((j) => j.stage === stageFilter),
    [uploadHistory, stageFilter],
  );

  const sortedPreviewNames = useMemo(() => {
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
    return selectedImageFiles.map((f) => f.name).sort((a, b) => collator.compare(a, b));
  }, [selectedImageFiles]);

  const handleStartUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetSeries = seriesList.find((s) => s.id === activeSeriesId);
    if (!targetSeries) {
      toast.warning('Selecione uma obra.');
      return;
    }
    if (sourceMode === 'PDF' && !selectedPdfFile) {
      toast.warning('Selecione um arquivo PDF.');
      return;
    }
    if (sourceMode === 'ZIP' && !selectedZipFile) {
      toast.warning('Selecione um arquivo ZIP ou CBZ.');
      return;
    }
    if (sourceMode === 'IMAGES' && selectedImageFiles.length === 0) {
      toast.warning('Selecione ao menos uma imagem PNG, JPG ou WebP.');
      return;
    }
    const num = Number(uploadChapterNum);
    if (Number.isNaN(num) || num < 0) {
      toast.warning('Número de capítulo inválido.');
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsProcessing(true);

    const parsedVol = uploadChapterVolume.trim() ? Number(uploadChapterVolume) : undefined;
    const volume =
      parsedVol !== undefined && Number.isFinite(parsedVol) && parsedVol >= 0 ? parsedVol : undefined;

    try {
      const result =
        sourceMode === 'PDF'
          ? await processAndUploadChapterPdf({
              file: selectedPdfFile!,
              series: targetSeries,
              chapterNumber: num,
              chapterTitle: uploadChapterTitle,
              volume,
              published: uploadPublished,
              accessTier: uploadAccessTier,
              signal: controller.signal,
              onProgress: (job) => setActiveJob(job),
            })
          : await processAndUploadChapterBatch({
              sourceType: sourceMode,
              zipFile: selectedZipFile || undefined,
              imageFiles: selectedImageFiles,
              series: targetSeries,
              chapterNumber: num,
              chapterTitle: uploadChapterTitle,
              volume,
              published: uploadPublished,
              accessTier: uploadAccessTier,
              signal: controller.signal,
              onProgress: (job) => setActiveJob(job),
            });

      yomiStorage.upsertChapterLocal(result.chapter);
      toast.success(
        `Capítulo ${result.chapter.number} processado com ${result.pages.length} páginas!`,
      );
      setSelectedPdfFile(null);
      setSelectedZipFile(null);
      setSelectedImageFiles([]);
      setUploadChapterTitle('');
      setUploadChapterVolume('');
      await Promise.all([loadManagedChapters(targetSeries.id), onReload()]);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Falha no envio do capítulo.');
      await onReload();
    } finally {
      abortControllerRef.current = null;
      setIsProcessing(false);
    }
  };

  const handleToggleChapterPublished = async (chap: Chapter) => {
    setSavingChapId(chap.id);
    try {
      const updated = await yomiFirestore.upsertChapter({
        ...chap,
        published: !chap.published,
      });
      yomiStorage.upsertChapterLocal(updated);
      const existingPages = await yomiFirestore.getChapterPages(chap.id);
      if (existingPages.length > 0) {
        await yomiFirestore.saveChapterPages(
          chap.id,
          chap.series_id,
          updated.published,
          existingPages,
          updated.access_tier === 'SUBSCRIBER' ? 'SUBSCRIBER' : 'FREE',
        );
      }
      toast.success(updated.published ? `Cap. ${chap.number} publicado!` : `Cap. ${chap.number} movido para rascunho.`);
      await loadManagedChapters(activeSeriesId);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar status do capítulo.');
    } finally {
      setSavingChapId(null);
    }
  };

  const handleSaveChapterEdit = async (chap: Chapter) => {
    const num = Number(editChapNumber);
    if (Number.isNaN(num) || num < 0) {
      toast.warning('Número de capítulo inválido.');
      return;
    }
    const parsedVol = editChapVolume.trim() ? Number(editChapVolume) : undefined;
    const validVol =
      parsedVol !== undefined && Number.isFinite(parsedVol) && parsedVol >= 0 ? parsedVol : undefined;
    setSavingChapId(chap.id);
    try {
      const updated = await yomiFirestore.upsertChapter({
        ...chap,
        number: num,
        title: editChapTitle.trim() || `Capítulo ${num}`,
        ...(validVol !== undefined ? { volume: validVol } : {}),
        access_tier: editChapAccessTier,
      });
      if ((chap.access_tier || 'FREE') !== editChapAccessTier) {
        const existingPages = await yomiFirestore.getChapterPages(chap.id);
        if (existingPages.length > 0) {
          await yomiFirestore.saveChapterPages(
            chap.id,
            chap.series_id,
            updated.published,
            existingPages,
            editChapAccessTier,
          );
        }
      }
      yomiStorage.upsertChapterLocal(updated);
      setEditingChapterId(null);
      toast.success(`Capítulo ${updated.number} atualizado!`);
      await loadManagedChapters(activeSeriesId);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar capítulo.');
    } finally {
      setSavingChapId(null);
    }
  };

  const handleDeleteChapter = async (chap: Chapter) => {
    setSavingChapId(chap.id);
    try {
      await yomiFirestore.deleteChapter(chap.id, chap.series_id);
      const targetSeries = seriesList.find((s) => s.id === chap.series_id);
      const remaining = await yomiFirestore.listChaptersBySeries(chap.series_id, true);
      if (targetSeries) {
        await yomiFirestore.upsertSeries({
          ...targetSeries,
          chapters_count: remaining.length,
          updated_at: new Date().toISOString(),
        });
      }
      await yomiFirestore.appendAuditLog({
        action: 'CHAPTER_DELETE',
        targetType: 'CHAPTER',
        targetId: chap.id,
        result: 'SUCCESS',
        details: `${targetSeries?.title || chap.series_id} Cap. ${chap.number} removido`,
      });
      toast.success(`Capítulo ${chap.number} removido.`);
      await Promise.all([loadManagedChapters(activeSeriesId), onReload()]);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao remover capítulo.');
    } finally {
      setSavingChapId(null);
    }
  };

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        title="Capítulos e uploads"
        subtitle="Envie capítulos por PDF, ZIP/CBZ ou lote de imagens (PNG/JPG/WebP) e gerencie tudo que já está publicado."
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <form
          onSubmit={handleStartUpload}
          className="xl:col-span-5 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/90 p-5 space-y-4 h-fit"
        >
          <h3 className="font-display text-lg font-semibold text-[var(--color-text)]">
            Enviar novo capítulo
          </h3>

          {/* Source Mode Switcher */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--color-background)] border border-[var(--color-border)] text-[11px] font-medium">
            {[
              { id: 'PDF' as const, label: 'PDF', icon: FileText },
              { id: 'ZIP' as const, label: 'ZIP / CBZ', icon: FileArchive },
              { id: 'IMAGES' as const, label: 'Imagens', icon: Images },
            ].map((opt) => {
              const Icon = opt.icon;
              const active = sourceMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSourceMode(opt.id)}
                  className={`py-2 px-2 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[var(--color-primary)] text-white font-semibold'
                      : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                  }`}
                >
                  <Icon size={13} />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <select
            required
            value={activeSeriesId}
            onChange={(e) => setUploadSeriesId(e.target.value)}
            className="w-full text-xs px-3 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)]"
          >
            <option value="">Selecione a obra...</option>
            {seriesList.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-3 gap-2.5">
            <input
              type="number"
              step="0.5"
              min="0"
              required
              value={uploadChapterNum}
              onChange={(e) => setUploadChapterNum(e.target.value)}
              placeholder="Nº cap."
              className="text-xs px-3 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)]"
            />
            <input
              type="number"
              min="0"
              max="1000"
              value={uploadChapterVolume}
              onChange={(e) => setUploadChapterVolume(e.target.value)}
              placeholder="Vol. (opc.)"
              className="text-xs px-3 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)]"
            />
            <input
              type="text"
              value={uploadChapterTitle}
              onChange={(e) => setUploadChapterTitle(e.target.value)}
              placeholder="Título opc."
              className="text-xs px-3 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)]"
            />
          </div>

          {sourceMode === 'PDF' && (
            <label className="block p-5 rounded-xl border border-dashed border-white/15 hover:border-[var(--color-primary)] bg-[var(--color-background)] text-center text-xs cursor-pointer transition-colors">
              <Upload size={22} className="mx-auto mb-2 text-[var(--color-primary)]" />
              <span className="text-[var(--color-text)] font-medium block">
                {selectedPdfFile ? selectedPdfFile.name : 'Selecionar arquivo PDF (até 150 MB / 300 pág.)'}
              </span>
              {selectedPdfFile && (
                <span className="text-[11px] font-mono text-[var(--color-text-muted)] mt-1 block">
                  {(selectedPdfFile.size / (1024 * 1024)).toFixed(2)} MB
                </span>
              )}
              <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => setSelectedPdfFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          )}

          {sourceMode === 'ZIP' && (
            <label className="block p-5 rounded-xl border border-dashed border-white/15 hover:border-[var(--color-primary)] bg-[var(--color-background)] text-center text-xs cursor-pointer transition-colors">
              <FileArchive size={22} className="mx-auto mb-2 text-[var(--color-gold)]" />
              <span className="text-[var(--color-text)] font-medium block">
                {selectedZipFile ? selectedZipFile.name : 'Selecionar arquivo ZIP ou CBZ (até 180 MB)'}
              </span>
              <span className="text-[11px] text-[var(--color-text-muted)] mt-1 block">
                As imagens são ordenadas numericamente e convertidas para WebP.
              </span>
              <input
                type="file"
                accept=".zip,.cbz,application/zip"
                onChange={(e) => setSelectedZipFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          )}

          {sourceMode === 'IMAGES' && (
            <div className="space-y-2">
              <label className="block p-5 rounded-xl border border-dashed border-white/15 hover:border-[var(--color-primary)] bg-[var(--color-background)] text-center text-xs cursor-pointer transition-colors">
                <Images size={22} className="mx-auto mb-2 text-[var(--color-manhwa)]" />
                <span className="text-[var(--color-text)] font-medium block">
                  {selectedImageFiles.length > 0
                    ? `${selectedImageFiles.length} imagem(ns) selecionada(s)`
                    : 'Selecionar imagens (PNG, JPG ou WebP)'}
                </span>
                <span className="text-[11px] text-[var(--color-text-muted)] mt-1 block">
                  Ordenação automática por nome (ex.: 01.png, 02.png, 10.png).
                </span>
                <input
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => setSelectedImageFiles(Array.from(e.target.files || []))}
                  className="hidden"
                />
              </label>
              {sortedPreviewNames.length > 0 && (
                <div className="max-h-24 overflow-y-auto rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] px-3 py-2 text-[10.5px] font-mono text-[var(--color-text-muted)]">
                  {sortedPreviewNames.slice(0, 8).join(' → ')}
                  {sortedPreviewNames.length > 8 && ` … (+${sortedPreviewNames.length - 8})`}
                </div>
              )}
            </div>
          )}

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[var(--color-text-muted)]">Acesso do capítulo</span>
              <select
                value={uploadAccessTier}
                onChange={(e) => setUploadAccessTier(e.target.value as ChapterAccessTier)}
                className="text-xs px-2.5 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)]"
              >
                <option value="FREE">Gratuito</option>
                <option value="SUBSCRIBER">Assinantes (bloqueado nas regras)</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs text-[var(--color-text)] cursor-pointer">
              <input
                type="checkbox"
                checked={uploadPublished}
                onChange={(e) => setUploadPublished(e.target.checked)}
                className="accent-[var(--color-primary)]"
              />
              <span>Publicar automaticamente apenas se 100% das páginas forem enviadas</span>
            </label>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={isProcessing || seriesList.length === 0}
              className="btn-yomi-primary flex-1 py-2.5 rounded-xl text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {isProcessing ? 'Processando páginas...' : 'Processar e enviar capítulo'}
            </button>
            {isProcessing && (
              <button
                type="button"
                onClick={() => abortControllerRef.current?.abort()}
                className="px-4 py-2.5 rounded-xl border border-rose-500/40 text-rose-300 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
            )}
          </div>

          {activeJob && (
            <div className="p-3.5 rounded-xl bg-[var(--color-background)] border border-[var(--color-border)] space-y-2 text-xs">
              <div className="flex items-center justify-between font-mono">
                <span className="text-[var(--color-primary)]">{activeJob.stage}</span>
                <span className="text-[var(--color-text)]">
                  {activeJob.processed_pages}/{activeJob.total_pages} pág.
                </span>
              </div>
              <div className="h-2 rounded-full bg-[var(--color-border)] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[var(--color-primary)] to-[var(--color-gold)] transition-all"
                  style={{
                    width: `${
                      activeJob.total_pages > 0
                        ? Math.round((activeJob.processed_pages / activeJob.total_pages) * 100)
                        : 15
                    }%`,
                  }}
                />
              </div>
              {activeJob.error_message && (
                <p className="text-rose-400">{activeJob.error_message}</p>
              )}
            </div>
          )}
        </form>

        <div className="xl:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center p-1 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] text-xs">
              <button
                type="button"
                onClick={() => setRightTab('CHAPTERS')}
                className={`px-3.5 py-1.5 rounded-lg font-medium cursor-pointer transition-colors ${
                  rightTab === 'CHAPTERS'
                    ? 'bg-[var(--color-primary)] text-white font-semibold'
                    : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                }`}
              >
                Capítulos da obra ({managedChapters.length})
              </button>
              <button
                type="button"
                onClick={() => setRightTab('HISTORY')}
                className={`px-3.5 py-1.5 rounded-lg font-medium cursor-pointer transition-colors ${
                  rightTab === 'HISTORY'
                    ? 'bg-[var(--color-primary)] text-white font-semibold'
                    : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                }`}
              >
                Histórico ({filteredJobs.length})
              </button>
            </div>

            {rightTab === 'HISTORY' ? (
              <select
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value as 'ALL' | ProcessingUploadJob['stage'])}
                className="text-xs px-3 py-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
              >
                <option value="ALL">Todos os estágios</option>
                <option value="COMPLETED">Concluídos</option>
                <option value="FAILED">Falhas</option>
                <option value="CANCELLED">Cancelados</option>
                <option value="UPLOADING">Em envio</option>
              </select>
            ) : (
              <button
                type="button"
                onClick={() => void loadManagedChapters(activeSeriesId)}
                className="text-xs px-3 py-1.5 rounded-xl border border-[var(--color-border)] hover:border-[var(--color-primary)]/60 text-[var(--color-text-muted)] hover:text-[var(--color-text)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw size={12} /> Atualizar
              </button>
            )}
          </div>

          {rightTab === 'CHAPTERS' ? (
            loadingChapters ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs text-[var(--color-text-muted)]">
                <Loader2 size={16} className="animate-spin text-[var(--color-primary)]" />
                Carregando capítulos...
              </div>
            ) : managedChapters.length === 0 ? (
              <EmptyState
                title="Nenhum capítulo cadastrado nesta obra"
                description="Use o formulário ao lado para enviar capítulos em PDF, ZIP/CBZ ou lote de imagens."
                icon={<BookOpen size={18} />}
              />
            ) : (
              <div className="space-y-2.5">
                {managedChapters.map((chap) => {
                  const isEditing = editingChapterId === chap.id;
                  const busy = savingChapId === chap.id;
                  return (
                    <div
                      key={chap.id}
                      className="p-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      {isEditing ? (
                        <div className="flex-1 flex flex-wrap items-center gap-2">
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            value={editChapNumber}
                            onChange={(e) => setEditChapNumber(e.target.value)}
                            className="w-20 px-2.5 py-1.5 rounded-lg border border-white/15 bg-[var(--color-background)] text-[var(--color-text)] font-mono text-xs"
                          />
                          <input
                            type="number"
                            min="0"
                            max="1000"
                            value={editChapVolume}
                            onChange={(e) => setEditChapVolume(e.target.value)}
                            placeholder="Vol."
                            className="w-16 px-2 py-1.5 rounded-lg border border-white/15 bg-[var(--color-background)] text-[var(--color-text)] font-mono text-xs"
                          />
                          <input
                            type="text"
                            value={editChapTitle}
                            onChange={(e) => setEditChapTitle(e.target.value)}
                            placeholder="Título do capítulo"
                            className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-[var(--color-text)] text-xs"
                          />
                          <select
                            value={editChapAccessTier}
                            onChange={(e) => setEditChapAccessTier(e.target.value as ChapterAccessTier)}
                            aria-label="Nível de acesso"
                            className="px-2.5 py-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-[var(--color-text)] text-xs"
                          >
                            <option value="FREE">Gratuito</option>
                            <option value="SUBSCRIBER">Assinantes</option>
                          </select>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSaveChapterEdit(chap)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Check size={13} /> Salvar
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingChapterId(null)}
                            className="p-1.5 rounded-lg border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
                            aria-label="Cancelar edição"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="min-w-0 flex items-center gap-3">
                            <span className="font-mono text-xs font-semibold text-[var(--color-gold)] w-9 shrink-0 tabular-nums">
                              #{String(chap.number).padStart(2, '0')}
                            </span>
                            <div className="min-w-0">
                              <div className="font-semibold text-[var(--color-text)] truncate flex items-center gap-1.5">
                                <span className="truncate">{chap.title || `Capítulo ${chap.number}`}</span>
                                {chap.volume !== undefined && (
                                  <span className="font-mono text-[10px] text-[var(--color-text-muted)] shrink-0">
                                    Vol. {chap.volume}
                                  </span>
                                )}
                                {chap.access_tier === 'SUBSCRIBER' && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--color-gold-soft)] border border-[var(--color-gold)]/35 font-mono text-[9.5px] font-semibold text-[var(--color-gold)] shrink-0">
                                    <Lock size={9} /> ASSINANTES
                                  </span>
                                )}
                              </div>
                              <div className="font-mono text-[10.5px] text-[var(--color-text-muted)] flex items-center gap-2">
                                <span>{chap.pages_count} páginas</span>
                                <span className={chap.published ? 'text-emerald-400' : 'text-amber-300'}>
                                  · {chap.published ? 'Publicado' : 'Rascunho'}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleToggleChapterPublished(chap)}
                              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50 ${
                                chap.published
                                  ? 'border-amber-500/35 text-amber-300 hover:bg-amber-500/10'
                                  : 'border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/10'
                              }`}
                            >
                              {chap.published ? <EyeOff size={12} /> : <Eye size={12} />}
                              {chap.published ? 'Ocultar' : 'Publicar'}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setEditingChapterId(chap.id);
                                setEditChapNumber(String(chap.number));
                                setEditChapVolume(chap.volume !== undefined ? String(chap.volume) : '');
                                setEditChapTitle(chap.title || '');
                                setEditChapAccessTier(chap.access_tier === 'SUBSCRIBER' ? 'SUBSCRIBER' : 'FREE');
                              }}
                              className="p-1.5 rounded-lg border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-primary)]/50 cursor-pointer transition-colors"
                              title="Editar capítulo"
                            >
                              <Edit3 size={13} />
                            </button>

                            {canDelete && (
                              <DeleteButton
                                label="Excluir"
                                onConfirm={async () => {
                                  await handleDeleteChapter(chap);
                                }}
                              />
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          ) : filteredJobs.length === 0 ? (
            <EmptyState
              title="Nenhum upload registrado"
              description="Os envios de PDF, ZIP/CBZ e imagens aparecerão aqui com progresso e diagnóstico de falhas."
              icon={<Upload size={18} />}
            />
          ) : (
            <div className="space-y-2.5">
              {filteredJobs.map((job) => (
                <div
                  key={job.id}
                  className="p-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/90 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--color-text)] truncate">
                        {job.series_title || job.series_id} · Cap. {job.chapter_number}
                      </div>
                      <div className="text-[var(--color-text-muted)] truncate">{job.file_name}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <StatusLabel
                        label={`${job.stage} (${job.processed_pages}/${job.total_pages})`}
                        variant={
                          job.stage === 'COMPLETED'
                            ? 'ok'
                            : job.stage === 'FAILED'
                              ? 'error'
                              : job.stage === 'CANCELLED'
                                ? 'warn'
                                : 'accent'
                        }
                      />
                      {(job.stage === 'FAILED' || job.stage === 'CANCELLED') && (
                        <button
                          type="button"
                          onClick={() => {
                            setUploadSeriesId(job.series_id);
                            setUploadChapterNum(String(job.chapter_number));
                            toast.info('Obra e capítulo preenchidos. Selecione os arquivos para reenviar.');
                          }}
                          className="px-2 py-1 rounded border border-white/15 hover:border-[var(--color-primary)] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw size={11} />
                          Reenviar
                        </button>
                      )}
                    </div>
                  </div>
                  {job.error_message && (
                    <p className="text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-md px-2.5 py-1.5 text-[11px]">
                      {job.error_message}
                    </p>
                  )}
                  <div className="font-mono text-[10px] text-[var(--color-text-muted)]">
                    {new Date(job.updated_at || job.created_at).toLocaleString('pt-BR')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
