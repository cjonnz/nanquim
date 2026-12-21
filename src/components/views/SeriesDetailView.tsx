import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  BookmarkCheck,
  BookOpen,
  CheckCircle2,
  Circle,
  Heart,
  Lock,
  Search,
  Share2,
  Star,
} from 'lucide-react';
import { Chapter, ReadingProgress, Series, UserEntitlement } from '../../types';
import { getFormatMeta, resolveSeriesFormat } from '../../utils/seriesFormat';
import { yomiStorage } from '../../services/storage';
import { FirestoreCursor, yomiFirestore } from '../../services/yomiFirestore';
import { canReadChapterClient, getUserEntitlement } from '../../services/entitlements';
import { isShowcaseId } from '../../data/showcaseCatalog';
import { useAuth } from '../../hooks/useAuth';
import { EditorialCover } from '../ui/EditorialCover';
import { EmptyCatalogArt } from '../ui/EmptyCatalogArt';
import { ChapterCommentsSection } from '../reader/ChapterCommentsSection';
import { toast } from '../ui/toaster';

interface SeriesDetailViewProps {
  seriesId: string;
  onBack: () => void;
  onOpenReader: (seriesId: string, chapterId: string, initialPage?: number) => void;
  onOpenAuthModal: (notice?: string) => void;
}

const CHAPTER_PAGE_SIZE = 40;

export const SeriesDetailView: React.FC<SeriesDetailViewProps> = ({
  seriesId,
  onBack,
  onOpenReader,
  onOpenAuthModal,
}) => {
  const { user, profile, isVisitor, isStaff, canManageCatalog } = useAuth();
  const canReadDrafts = isStaff && canManageCatalog;
  const isDemo = isShowcaseId(seriesId);

  const [series, setSeries] = useState<Series | undefined>(() => yomiStorage.getSeriesById(seriesId));
  const [chapters, setChapters] = useState<Chapter[]>(() =>
    isDemo ? yomiStorage.getChaptersBySeries(seriesId) : [],
  );
  const [chaptersCursor, setChaptersCursor] = useState<FirestoreCursor>(null);
  const [hasMoreChapters, setHasMoreChapters] = useState(false);
  const [loadingChapters, setLoadingChapters] = useState(!isDemo);
  const [loadingMoreChapters, setLoadingMoreChapters] = useState(false);
  const [demoVisibleCount, setDemoVisibleCount] = useState(CHAPTER_PAGE_SIZE);

  const [entitlement, setEntitlement] = useState<UserEntitlement | null>(null);
  const [isFavorite, setIsFavorite] = useState(() => yomiStorage.getFavorites().includes(seriesId));
  const [libraryStatus, setLibraryStatus] = useState<string>(
    () => yomiStorage.getLibraryStatusMap()[seriesId] || '',
  );
  const [userRating, setUserRating] = useState<number>(0);
  const [progressTick, setProgressTick] = useState(0);
  const [synopsisExpanded, setSynopsisExpanded] = useState(false);

  const [chapterSort, setChapterSort] = useState<'ASC' | 'DESC'>('ASC');
  const [chapterFilter, setChapterFilter] = useState<'ALL' | 'UNREAD' | 'READ'>('ALL');
  const [chapterQuery, setChapterQuery] = useState('');
  const chaptersReqIdRef = useRef(0);

  // Reset local state when navigating to a different series
  useEffect(() => {
    setSynopsisExpanded(false);
    setDemoVisibleCount(CHAPTER_PAGE_SIZE);
    setSeries(yomiStorage.getSeriesById(seriesId));
    setIsFavorite(yomiStorage.getFavorites().includes(seriesId));
    setLibraryStatus(yomiStorage.getLibraryStatusMap()[seriesId] || '');
    setUserRating(0);
    setChapterQuery('');
    setChapterFilter('ALL');
    setChaptersCursor(null);
    setHasMoreChapters(false);
    if (!isDemo) {
      setChapters([]);
    }
  }, [seriesId, isDemo]);

  // Keep series meta & local reading progress synced
  useEffect(() => {
    const syncLocal = () => {
      setSeries(yomiStorage.getSeriesById(seriesId));
      setIsFavorite(yomiStorage.getFavorites().includes(seriesId));
      setLibraryStatus(yomiStorage.getLibraryStatusMap()[seriesId] || '');
      setProgressTick((t) => t + 1);
    };
    const unsub = yomiStorage.subscribe(syncLocal);
    void yomiStorage.syncCatalogFromFirestore(canReadDrafts);
    return () => unsub();
  }, [seriesId, canReadDrafts]);

  // Fetch chapters with real Firestore cursor pagination (respecting ASC / DESC order)
  const loadChaptersInitial = useCallback(async () => {
    const reqId = ++chaptersReqIdRef.current;
    if (isDemo) {
      const local = yomiStorage.getChaptersBySeries(seriesId);
      setChapters(
        chapterSort === 'DESC' ? [...local].sort((a, b) => b.number - a.number) : local,
      );
      setHasMoreChapters(false);
      setChaptersCursor(null);
      setLoadingChapters(false);
      return;
    }

    setLoadingChapters(true);
    try {
      const page = await yomiFirestore.listChaptersBySeriesPage(
        seriesId,
        CHAPTER_PAGE_SIZE,
        null,
        canReadDrafts,
        chapterSort,
      );
      if (reqId !== chaptersReqIdRef.current) return;
      setChapters(page.items);
      setChaptersCursor(page.lastDoc);
      setHasMoreChapters(page.hasMore);
      // Keep local chapter cache warmed for reader/profile lookups
      page.items.forEach((chap) => yomiStorage.upsertChapterLocal(chap));
    } catch {
      if (reqId !== chaptersReqIdRef.current) return;
      const fallback = yomiStorage.getChaptersBySeries(seriesId);
      setChapters(
        chapterSort === 'DESC' ? [...fallback].sort((a, b) => b.number - a.number) : fallback,
      );
      setChaptersCursor(null);
      setHasMoreChapters(false);
    } finally {
      if (reqId === chaptersReqIdRef.current) setLoadingChapters(false);
    }
  }, [seriesId, canReadDrafts, chapterSort, isDemo]);

  useEffect(() => {
    void loadChaptersInitial();
  }, [loadChaptersInitial]);

  const handleLoadMoreChapters = async () => {
    if (isDemo) {
      setDemoVisibleCount((n) => n + CHAPTER_PAGE_SIZE);
      return;
    }
    if (loadingMoreChapters || !hasMoreChapters || !chaptersCursor) return;
    setLoadingMoreChapters(true);
    try {
      const page = await yomiFirestore.listChaptersBySeriesPage(
        seriesId,
        CHAPTER_PAGE_SIZE,
        chaptersCursor,
        canReadDrafts,
        chapterSort,
      );
      setChapters((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        const nextItems = page.items.filter((c) => !seen.has(c.id));
        nextItems.forEach((chap) => yomiStorage.upsertChapterLocal(chap));
        return [...prev, ...nextItems];
      });
      setChaptersCursor(page.lastDoc);
      setHasMoreChapters(page.hasMore);
    } catch {
      toast.error('Não foi possível carregar mais capítulos.');
    } finally {
      setLoadingMoreChapters(false);
    }
  };

  useEffect(() => {
    let active = true;
    if (isVisitor || !user?.uid) {
      setEntitlement(null);
      return;
    }
    void getUserEntitlement(user.uid)
      .then((res) => {
        if (active) setEntitlement(res);
      })
      .catch(() => {
        if (active) setEntitlement(null);
      });
    return () => {
      active = false;
    };
  }, [isVisitor, user?.uid]);

  const progressMap = useMemo(() => {
    void progressTick;
    const map = new Map<string, ReadingProgress>();
    if (!isVisitor && user?.uid) {
      yomiStorage.getReadingProgress(seriesId, user.uid).forEach((p) => {
        map.set(p.chapter_id, p);
      });
    }
    return map;
  }, [isVisitor, user?.uid, seriesId, progressTick]);

  const totalChaptersCount = Math.max(series?.chapters_count || 0, chapters.length);

  const resumeInfo = useMemo(() => {
    void progressTick;
    if (isVisitor || !user?.uid) {
      return {
        latestProgress: null,
        completedChapterIds: new Set<string>(),
        completedCount: 0,
        overallPercent: 0,
        hasAnyProgress: false,
      };
    }
    return yomiStorage.getSeriesResumeInfo(seriesId, totalChaptersCount, user.uid);
  }, [isVisitor, user?.uid, seriesId, totalChaptersCount, progressTick]);

  const ascChapters = useMemo(
    () => [...chapters].sort((a, b) => a.number - b.number),
    [chapters],
  );

  const primaryCta = useMemo(() => {
    if (ascChapters.length === 0) return null;
    const first = ascChapters[0];
    if (!resumeInfo.hasAnyProgress) {
      return {
        chapter: first,
        page: 1,
        label: 'Começar leitura',
        sublabel: `Cap. ${first.number}`,
      };
    }

    const latest = resumeInfo.latestProgress;
    if (latest) {
      const latestChap =
        ascChapters.find((c) => c.id === latest.chapter_id) ||
        yomiStorage.getChapterById(latest.chapter_id);
      if (latestChap && !latest.completed && latest.percentage < 95) {
        const pageNum = Math.max(1, latest.page || 1);
        return {
          chapter: latestChap,
          page: pageNum,
          label: `Continuar leitura — Cap. ${latestChap.number}, pág. ${pageNum}`,
          sublabel: null,
        };
      }
      if (latestChap) {
        const idx = ascChapters.findIndex((c) => c.id === latestChap.id);
        const nextUnread =
          idx >= 0
            ? ascChapters.slice(idx + 1).find((c) => !resumeInfo.completedChapterIds.has(c.id))
            : undefined;
        if (nextUnread) {
          return {
            chapter: nextUnread,
            page: 1,
            label: `Continuar leitura — Cap. ${nextUnread.number}, pág. 1`,
            sublabel: null,
          };
        }
      }
    }

    const anyUnread = ascChapters.find((c) => !resumeInfo.completedChapterIds.has(c.id));
    if (anyUnread) {
      return {
        chapter: anyUnread,
        page: 1,
        label: `Continuar leitura — Cap. ${anyUnread.number}, pág. 1`,
        sublabel: null,
      };
    }

    return {
      chapter: first,
      page: 1,
      label: 'Reler obra',
      sublabel: 'Concluída',
    };
  }, [ascChapters, resumeInfo]);

  const displayedChapters = useMemo(() => {
    const q = chapterQuery.trim().toLowerCase();
    const filtered = chapters.filter((chap) => {
      const isRead = resumeInfo.completedChapterIds.has(chap.id);
      if (chapterFilter === 'READ' && !isRead) return false;
      if (chapterFilter === 'UNREAD' && isRead) return false;
      if (q) {
        const matchNum = String(chap.number).includes(q);
        const matchTitle = (chap.title || '').toLowerCase().includes(q);
        return matchNum || matchTitle;
      }
      return true;
    });
    return isDemo ? filtered.slice(0, demoVisibleCount) : filtered;
  }, [chapters, resumeInfo.completedChapterIds, chapterFilter, chapterQuery, isDemo, demoVisibleCount]);

  const hasMoreVisible = isDemo
    ? chapters.length > demoVisibleCount && !chapterQuery.trim() && chapterFilter === 'ALL'
    : hasMoreChapters;

  const requireReaderAuth = (reason: string): boolean => {
    if (isVisitor || !user || !profile) {
      onOpenAuthModal(reason);
      return false;
    }
    return true;
  };

  if (!series) {
    return (
      <div className="py-10">
        <EmptyCatalogArt
          title="Obra não encontrada"
          description="Este título não está disponível no catálogo atual."
          primaryLabel="Voltar ao Catálogo"
          onPrimaryAction={onBack}
        />
      </div>
    );
  }

  const formatMeta = getFormatMeta(resolveSeriesFormat(series));
  const statusLabel =
    series.status === 'FINALIZADO'
      ? 'Finalizado'
      : series.status === 'HIATO'
        ? 'Hiato'
        : 'Em lançamento';
  const isLongSynopsis = (series.synopsis || '').length > 260;

  const handleRate = async (score: number) => {
    if (!requireReaderAuth('Entre com sua conta Google para avaliar esta obra.')) return;
    setUserRating(score);
    if (isDemo) {
      toast.success(`Avaliação de ${score} estrela(s) salva localmente (demonstração).`);
      return;
    }
    try {
      await yomiFirestore.rateSeries(series.id, score);
      toast.success(`Avaliação de ${score} estrela(s) salva.`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao registrar avaliação.');
    }
  };

  const handleToggleFavorite = () => {
    if (!requireReaderAuth('Entre com sua conta Google para favoritar obras.')) return;
    const next = yomiStorage.toggleFavorite(series.id);
    setIsFavorite(next);
    toast.success(next ? 'Adicionada aos favoritos.' : 'Removida dos favoritos.');
  };

  const handleLibraryStatusChange = (status: string) => {
    if (!requireReaderAuth('Entre com sua conta Google para organizar sua biblioteca.')) return;
    yomiStorage.setSeriesLibraryStatus(series.id, status || null);
    setLibraryStatus(status);
    toast.success(status ? 'Biblioteca atualizada.' : 'Removida da biblioteca.');
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}#/series/${encodeURIComponent(series.id)}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${series.title} — NANQUIM`,
          text: `Confira ${series.title} no NANQUIM`,
          url: shareUrl,
        });
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      toast.success('Link da obra copiado.');
    } catch {
      toast.info('Não foi possível compartilhar automaticamente.');
    }
  };

  const handleOpenChapter = (chap: Chapter, page = 1) => {
    if (!canReadChapterClient(chap, entitlement, canReadDrafts)) {
      if (isVisitor || !user) {
        onOpenAuthModal('Entre com sua conta Google para verificar seu acesso a este capítulo.');
        return;
      }
      toast.info(
        'Capítulo exclusivo para assinantes. A ativação de planos e pagamentos será liberada em uma etapa futura.',
      );
      return;
    }
    onOpenReader(series.id, chap.id, page);
  };

  const handleToggleChapterRead = (chap: Chapter, currentlyRead: boolean) => {
    if (!requireReaderAuth('Entre com sua conta Google para marcar capítulos como lidos.')) return;
    yomiStorage.setChapterReadStatus({
      series_id: series.id,
      chapter_id: chap.id,
      totalPages: chap.pages_count || 1,
      read: !currentlyRead,
    });
    toast.success(
      !currentlyRead
        ? `Cap. ${chap.number} marcado como lido.`
        : `Cap. ${chap.number} marcado como não lido.`,
    );
  };

  return (
    <div className="space-y-12 pb-20">
      <button
        type="button"
        onClick={onBack}
        className="link-editorial text-xs font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
      >
        <ArrowLeft size={14} /> Voltar ao catálogo
      </button>

      {/* Clean Editorial Monograph Header — no blur background or glow orbs */}
      <header className="grid grid-cols-1 md:grid-cols-[220px_1fr] lg:grid-cols-[248px_1fr] gap-8 lg:gap-12 items-start pb-10 border-b border-[var(--color-border)]">
        <div className="w-48 sm:w-56 md:w-full aspect-[3/4] rounded-lg overflow-hidden nanquim-book-frame bg-[var(--color-surface)] border border-[var(--color-border)] mx-auto md:mx-0">
          <EditorialCover
            title={series.title}
            author={series.author}
            genre={series.genres?.[0]}
            coverUrl={series.cover_url}
          />
        </div>

        <div className="space-y-6">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--color-text-muted)]">
              <span className="text-[var(--color-primary)] font-semibold">{formatMeta.label}</span>
              <span aria-hidden="true">·</span>
              <span>{statusLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{totalChaptersCount} capítulos</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl font-semibold leading-[1.06] text-[var(--color-text)]">
              {series.title}
            </h1>

            <p className="text-sm text-[var(--color-text-muted)]">
              Por <span className="text-[var(--color-text)] font-medium">{series.author}</span>
              {series.artist && series.artist !== series.author && (
                <>
                  {' '}· Arte de <span className="text-[var(--color-text)] font-medium">{series.artist}</span>
                </>
              )}
            </p>
          </div>

          {/* Primary & Secondary Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            {primaryCta && (
              <button
                type="button"
                onClick={() => handleOpenChapter(primaryCta.chapter, primaryCta.page)}
                className="btn-yomi-primary h-10 px-5 rounded-lg text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <BookOpen size={15} />
                <span>{primaryCta.label}</span>
                {primaryCta.sublabel && (
                  <span className="font-mono text-[10px] opacity-85">· {primaryCta.sublabel}</span>
                )}
              </button>
            )}

            <div className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)]">
              <BookmarkCheck size={14} className="text-[var(--color-text-muted)] shrink-0" />
              <select
                aria-label="Status na biblioteca"
                value={libraryStatus}
                onChange={(e) => handleLibraryStatusChange(e.target.value)}
                className="bg-transparent text-xs text-[var(--color-text)] focus:outline-none cursor-pointer"
              >
                <option value="">Biblioteca</option>
                <option value="LENDO">Lendo</option>
                <option value="PLANEJO_LER">Planejo Ler</option>
                <option value="CONCLUIDO">Concluído</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleToggleFavorite}
              className={`h-10 px-3.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                isFavorite
                  ? 'border-[var(--color-primary)]/60 bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                  : 'border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)] hover:border-[var(--color-primary)]/60'
              }`}
              aria-label={isFavorite ? 'Remover dos favoritos' : 'Favoritar'}
            >
              <Heart size={14} className={isFavorite ? 'fill-current' : ''} />
              <span className="hidden sm:inline">{isFavorite ? 'Favorita' : 'Favoritar'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleShare()}
              className="h-10 px-3.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-xs font-medium text-[var(--color-text)] hover:border-[var(--color-primary)]/60 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              aria-label="Compartilhar obra"
            >
              <Share2 size={14} />
              <span className="hidden sm:inline">Compartilhar</span>
            </button>
          </div>

          {/* Series Progress Indicator */}
          {!isVisitor && totalChaptersCount > 0 && resumeInfo.hasAnyProgress && (
            <div className="max-w-md space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[var(--color-text-muted)]">
                <span>
                  {resumeInfo.completedCount} de {totalChaptersCount} capítulos concluídos
                </span>
                <span className="text-[var(--color-text)] font-semibold">{resumeInfo.overallPercent}%</span>
              </div>
              <div className="h-1 w-full bg-[var(--color-border-strong)] overflow-hidden">
                <div
                  className="h-full bg-[var(--color-primary)] transition-transform duration-300 origin-left"
                  style={{ transform: `scaleX(${Math.max(0.02, resumeInfo.overallPercent / 100)})` }}
                />
              </div>
            </div>
          )}

          {/* Expandable Synopsis */}
          <div className="space-y-1.5 max-w-2xl">
            <p
              className={`text-sm sm:text-[15px] text-[var(--color-tagline)] leading-relaxed ${
                !synopsisExpanded && isLongSynopsis ? 'line-clamp-4' : ''
              }`}
            >
              {series.synopsis || 'Nenhuma sinopse cadastrada para esta obra ainda.'}
            </p>
            {isLongSynopsis && (
              <button
                type="button"
                onClick={() => setSynopsisExpanded((v) => !v)}
                className="text-xs font-mono font-medium text-[var(--color-primary)] hover:underline cursor-pointer"
              >
                {synopsisExpanded ? 'Ver menos' : 'Ver mais'}
              </button>
            )}
          </div>

          {/* Editorial Metadata & Rating */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 border-t border-[var(--color-border)] text-xs">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--color-text-muted)] block">
                Idioma
              </span>
              <span className="text-[var(--color-text)] font-medium mt-0.5 block">
                {series.language || 'pt-BR'}
              </span>
            </div>
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--color-text-muted)] block">
                Status
              </span>
              <span className="text-[var(--color-text)] font-medium mt-0.5 block">{statusLabel}</span>
            </div>
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--color-text-muted)] block">
                Gêneros
              </span>
              <span className="text-[var(--color-text)] font-medium mt-0.5 block truncate">
                {series.genres?.length ? series.genres.join(', ') : 'Editorial'}
              </span>
            </div>
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--color-text-muted)] block">
                Avaliação
              </span>
              <div className="flex items-center gap-0.5 mt-0.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => void handleRate(star)}
                    className="p-0.5 cursor-pointer"
                    aria-label={`Avaliar com ${star} estrelas`}
                  >
                    <Star
                      size={13}
                      className={
                        star <= (userRating || Math.round(series.rating_avg || 0))
                          ? 'text-[var(--color-gold)] fill-[var(--color-gold)]'
                          : 'text-[var(--color-border-strong)]'
                      }
                    />
                  </button>
                ))}
                <span className="font-mono text-[11px] text-[var(--color-text-muted)] ml-1 tabular-nums">
                  {series.rating_avg ? series.rating_avg.toFixed(1) : '—'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Paginated Chapters Section */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-[var(--color-border)]">
          <div className="flex items-baseline gap-3">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold">Capítulos</h2>
            <span className="font-mono text-xs text-[var(--color-text-muted)] tabular-nums">
              {chapterQuery.trim() || chapterFilter !== 'ALL'
                ? `${displayedChapters.length} exibidos (${chapters.length} carregados)`
                : `${chapters.length} carregados`}
              {totalChaptersCount > chapters.length ? ` de ${totalChaptersCount}` : ''}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-2 text-[var(--color-text-muted)]" />
              <input
                type="text"
                value={chapterQuery}
                onChange={(e) => setChapterQuery(e.target.value)}
                placeholder="Número ou título..."
                className="pl-7 pr-2.5 py-1.5 w-36 sm:w-44 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-xs text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-[var(--color-primary)]"
              />
            </div>

            {!isVisitor && (
              <div className="inline-flex items-center p-0.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
                {[
                  { id: 'ALL' as const, label: 'Todos' },
                  { id: 'UNREAD' as const, label: 'Não lidos' },
                  { id: 'READ' as const, label: 'Lidos' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setChapterFilter(opt.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                      chapterFilter === opt.id
                        ? 'bg-[var(--color-primary)] text-white'
                        : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setChapterSort((s) => (s === 'ASC' ? 'DESC' : 'ASC'))}
              className="px-3 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-primary)]/60 text-[11px] font-medium text-[var(--color-text)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <ArrowUpDown size={12} className="text-[var(--color-text-muted)]" />
              {chapterSort === 'ASC' ? 'Mais antigos' : 'Mais recentes'}
            </button>
          </div>
        </div>

        {hasMoreChapters && (chapterQuery.trim() || chapterFilter !== 'ALL') && (
          <p className="text-[11px] font-mono text-[var(--color-text-muted)]">
            A busca e os filtros atuam apenas nos {chapters.length} capítulos já carregados. Carregue mais para ampliar o resultado.
          </p>
        )}

        {loadingChapters ? (
          <div className="py-10 text-xs font-mono text-[var(--color-text-muted)]">
            Carregando capítulos...
          </div>
        ) : chapters.length === 0 ? (
          <div className="py-12 border-b border-[var(--color-border)] text-center text-sm text-[var(--color-text-muted)]">
            Nenhum capítulo publicado para esta obra ainda.
          </div>
        ) : displayedChapters.length === 0 ? (
          <div className="py-10 border-b border-[var(--color-border)] text-center text-sm text-[var(--color-text-muted)]">
            Nenhum capítulo corresponde ao filtro atual.
          </div>
        ) : (
          <div className="divide-y divide-[var(--color-border)]">
            {displayedChapters.map((chap) => {
              const prog = progressMap.get(chap.id);
              const isRead = resumeInfo.completedChapterIds.has(chap.id);
              const inProgress = Boolean(prog && !isRead && (prog.page > 1 || prog.percentage > 0));
              const startPage = inProgress ? Math.max(1, prog?.page || 1) : 1;
              const isSubscriberOnly = chap.access_tier === 'SUBSCRIBER';
              const stateLabel = isRead
                ? 'Concluído'
                : inProgress && prog
                  ? `Em andamento · pág. ${prog.page}`
                  : 'Não iniciado';

              return (
                <div
                  key={chap.id}
                  className={`py-3.5 px-1 flex items-center justify-between gap-3 hover:bg-[var(--color-surface-soft)] transition-colors ${
                    isRead ? 'opacity-70 hover:opacity-100' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleToggleChapterRead(chap, isRead)}
                    title={isRead ? 'Marcar como não lido' : 'Marcar como concluído'}
                    className={`p-1 rounded-full cursor-pointer transition-colors shrink-0 ${
                      isRead
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : inProgress
                          ? 'text-[var(--color-primary)]'
                          : 'text-[var(--color-text-muted)]/60 hover:text-[var(--color-text)]'
                    }`}
                  >
                    {isRead ? <CheckCircle2 size={17} /> : <Circle size={17} />}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenChapter(chap, startPage)}
                    className="flex-1 text-left min-w-0 flex items-center gap-4 cursor-pointer group"
                  >
                    <span className="font-mono text-sm font-medium text-[var(--color-text-muted)] w-10 shrink-0 tabular-nums">
                      {String(chap.number).padStart(2, '0')}
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="font-display text-lg font-semibold truncate text-[var(--color-text)] group-hover:text-[var(--color-primary)] transition-colors flex items-center gap-2">
                        <span className="truncate">{chap.title || `Capítulo ${chap.number}`}</span>
                        {isSubscriberOnly && (
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--color-gold)] shrink-0">
                            <Lock size={11} />
                            Assinantes
                          </span>
                        )}
                        {!chap.published && (
                          <span className="font-mono text-[10px] text-amber-500 shrink-0">
                            Rascunho
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-[var(--color-text-muted)] flex flex-wrap items-center gap-2">
                        <span>{chap.pages_count} págs.</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            isRead
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : inProgress
                                ? 'text-[var(--color-primary)]'
                                : ''
                          }
                        >
                          {stateLabel}
                        </span>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-[var(--color-text-muted)] group-hover:text-[var(--color-primary)] shrink-0 hidden sm:inline">
                      {isRead ? 'Reler' : inProgress ? 'Retomar' : 'Ler'}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {hasMoreVisible && (
          <div className="pt-3">
            <button
              type="button"
              disabled={loadingMoreChapters}
              onClick={() => void handleLoadMoreChapters()}
              className="h-9 px-4 rounded-lg border border-[var(--color-border-strong)] hover:border-[var(--color-primary)] text-xs font-mono text-[var(--color-text)] cursor-pointer transition-colors disabled:opacity-50"
            >
              {loadingMoreChapters ? 'Carregando...' : 'Carregar mais capítulos'}
            </button>
          </div>
        )}
      </section>

      {/* General Series Discussion (strictly separated: chapterId = null) */}
      <ChapterCommentsSection
        seriesId={series.id}
        chapterId={null}
        title="Discussão Geral da Obra"
        placeholder="Compartilhe impressões gerais sobre esta obra (sem spoilers de capítulos recentes)..."
        onRequireAuth={() =>
          onOpenAuthModal('Entre com sua conta Google verificada para participar da discussão.')
        }
      />
    </div>
  );
};
