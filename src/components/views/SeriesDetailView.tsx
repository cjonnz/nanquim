import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  BookOpen,
  Heart,
  Star,
  Download,
  Flag,
  MessageSquare,
  Send,
  Trash2,
  EyeOff,
  Check,
  CheckCircle2,
  Circle,
  BookmarkCheck,
  Search,
  Lock,
} from 'lucide-react';
import { Chapter, CommentItem, ReadingProgress, Series, UserEntitlement } from '../../types';
import { getFormatMeta, resolveSeriesFormat } from '../../utils/seriesFormat';
import { yomiStorage } from '../../services/storage';
import { yomiFirestore } from '../../services/yomiFirestore';
import { canReadChapterClient, getUserEntitlement } from '../../services/entitlements';
import { getShowcaseChapterPages, isShowcaseId } from '../../data/showcaseCatalog';
import { useAuth } from '../../hooks/useAuth';
import { EditorialCover } from '../ui/EditorialCover';
import { EmptyCatalogArt } from '../ui/EmptyCatalogArt';
import { toast } from '../ui/toaster';

interface SeriesDetailViewProps {
  seriesId: string;
  onBack: () => void;
  onOpenReader: (seriesId: string, chapterId: string, initialPage?: number) => void;
  onOpenAuthModal: (notice?: string) => void;
}

export const SeriesDetailView: React.FC<SeriesDetailViewProps> = ({
  seriesId,
  onBack,
  onOpenReader,
  onOpenAuthModal,
}) => {
  const { user, profile, isVisitor, isStaff, canManageCatalog, canModerate } = useAuth();
  const canReadDrafts = isStaff && canManageCatalog;
  const canReadModerated = isStaff && canModerate;

  const [series, setSeries] = useState<Series | undefined>(() => yomiStorage.getSeriesById(seriesId));
  const [chapters, setChapters] = useState<Chapter[]>(() => yomiStorage.getChaptersBySeries(seriesId));
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentText, setCommentText] = useState('');
  const [isSpoiler, setIsSpoiler] = useState(false);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [downloadingChapterId, setDownloadingChapterId] = useState<string | null>(null);
  const [downloadProgressLabel, setDownloadProgressLabel] = useState<string | null>(null);
  const [entitlement, setEntitlement] = useState<UserEntitlement | null>(null);
  const [isFavorite, setIsFavorite] = useState(() => yomiStorage.getFavorites().includes(seriesId));
  const [libraryStatus, setLibraryStatus] = useState<string>(
    () => yomiStorage.getLibraryStatusMap()[seriesId] || '',
  );
  const [userRating, setUserRating] = useState<number>(0);
  const [progressTick, setProgressTick] = useState(0);
  const [chapterSort, setChapterSort] = useState<'ASC' | 'DESC'>('ASC');
  const [chapterFilter, setChapterFilter] = useState<'ALL' | 'UNREAD' | 'READ'>('ALL');
  const [chapterQuery, setChapterQuery] = useState('');

  const loadComments = useCallback(async () => {
    try {
      const list = await yomiFirestore.listComments(seriesId, null, canReadModerated);
      setComments(list);
    } catch {
      setComments([]);
    }
  }, [seriesId, canReadModerated]);

  useEffect(() => {
    const syncLocal = () => {
      setSeries(yomiStorage.getSeriesById(seriesId));
      setChapters(yomiStorage.getChaptersBySeries(seriesId));
      setIsFavorite(yomiStorage.getFavorites().includes(seriesId));
      setLibraryStatus(yomiStorage.getLibraryStatusMap()[seriesId] || '');
      setProgressTick((t) => t + 1);
    };
    const unsub = yomiStorage.subscribe(syncLocal);
    void yomiStorage.syncCatalogFromFirestore(canReadDrafts);
    void yomiStorage.syncSeriesChapters(seriesId, canReadDrafts);
    void loadComments();
    return () => unsub();
  }, [seriesId, canReadDrafts, loadComments]);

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
    return yomiStorage.getSeriesResumeInfo(seriesId, chapters.length, user.uid);
  }, [isVisitor, user?.uid, seriesId, chapters.length, progressTick]);

  const sortedOrderedChapters = useMemo(
    () => [...chapters].sort((a, b) => a.number - b.number),
    [chapters],
  );

  const primaryCta = useMemo(() => {
    if (sortedOrderedChapters.length === 0) return null;
    const first = sortedOrderedChapters[0];
    if (!resumeInfo.hasAnyProgress) {
      return {
        chapter: first,
        page: 1,
        label: `Ler Capítulo ${first.number}`,
        sublabel: null as string | null,
        isResume: false,
      };
    }

    const latest = resumeInfo.latestProgress;
    if (latest) {
      const latestChap = sortedOrderedChapters.find((c) => c.id === latest.chapter_id);
      if (latestChap && !latest.completed && latest.percentage < 95) {
        return {
          chapter: latestChap,
          page: Math.max(1, latest.page || 1),
          label: `Continuar Cap. ${latestChap.number}`,
          sublabel: `Pág. ${latest.page || 1}`,
          isResume: true,
        };
      }
      if (latestChap) {
        const idx = sortedOrderedChapters.findIndex((c) => c.id === latestChap.id);
        const nextUnread = sortedOrderedChapters
          .slice(idx + 1)
          .find((c) => !resumeInfo.completedChapterIds.has(c.id));
        if (nextUnread) {
          return {
            chapter: nextUnread,
            page: 1,
            label: `Continuar Cap. ${nextUnread.number}`,
            sublabel: null,
            isResume: true,
          };
        }
      }
    }

    const anyUnread = sortedOrderedChapters.find(
      (c) => !resumeInfo.completedChapterIds.has(c.id),
    );
    if (anyUnread) {
      return {
        chapter: anyUnread,
        page: 1,
        label: `Continuar Cap. ${anyUnread.number}`,
        sublabel: null,
        isResume: true,
      };
    }

    return {
      chapter: first,
      page: 1,
      label: `Reler Cap. ${first.number}`,
      sublabel: 'Concluída',
      isResume: false,
    };
  }, [sortedOrderedChapters, resumeInfo]);

  const displayedChapters = useMemo(() => {
    const q = chapterQuery.trim().toLowerCase();
    const filtered = sortedOrderedChapters.filter((chap) => {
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
    return chapterSort === 'DESC' ? filtered.reverse() : filtered;
  }, [sortedOrderedChapters, resumeInfo.completedChapterIds, chapterFilter, chapterQuery, chapterSort]);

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

  const handleRate = async (score: number) => {
    if (!requireReaderAuth('Entre com sua conta Google para avaliar esta obra.')) return;
    setUserRating(score);
    if (isShowcaseId(series.id)) {
      toast.success(`Avaliação de ${score} estrela(s) salva localmente (obra de demonstração).`);
      return;
    }
    try {
      await yomiFirestore.rateSeries(series.id, score);
      toast.success(`Avaliação de ${score} estrela(s) salva!`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao registrar avaliação.');
    }
  };

  const handleToggleFavorite = () => {
    if (!requireReaderAuth('Entre com sua conta Google para favoritar obras.')) return;
    const next = yomiStorage.toggleFavorite(series.id);
    setIsFavorite(next);
    toast.success(next ? 'Adicionada aos favoritos!' : 'Removida dos favoritos.');
  };

  const handleLibraryStatusChange = (status: string) => {
    if (!requireReaderAuth('Entre com sua conta Google para organizar sua biblioteca.')) return;
    yomiStorage.setSeriesLibraryStatus(series.id, status || null);
    setLibraryStatus(status);
    toast.success(status ? 'Biblioteca atualizada!' : 'Removida da biblioteca.');
  };

  const handleOpenChapter = (chap: Chapter, page = 1) => {
    if (!canReadChapterClient(chap, entitlement, canReadDrafts)) {
      if (isVisitor || !user) {
        onOpenAuthModal('Entre com sua conta Google para verificar seu acesso a este capítulo.');
        return;
      }
      toast.info(
        'Capítulo exclusivo para assinantes. A ativação de planos e pagamentos será liberada na próxima etapa.',
      );
      return;
    }
    onOpenReader(series.id, chap.id, page);
  };

  const handleDownloadOffline = async (chap: Chapter) => {
    if (!requireReaderAuth('Entre com sua conta Google para baixar capítulos offline.')) return;
    if (!canReadChapterClient(chap, entitlement, canReadDrafts)) {
      toast.info(
        'Apenas capítulos gratuitos ou liberados na sua assinatura podem ser salvos offline.',
      );
      return;
    }
    setDownloadingChapterId(chap.id);
    setDownloadProgressLabel('0%');
    try {
      const pages = isShowcaseId(chap.id)
        ? getShowcaseChapterPages(chap.id)
        : await yomiFirestore.getChapterPages(chap.id);
      if (pages.length === 0) {
        toast.warning('Este capítulo ainda não possui páginas renderizadas.');
        return;
      }
      const saved = await yomiStorage.downloadChapterOffline(series, chap, pages, (done, total) => {
        setDownloadProgressLabel(`${Math.round((done / total) * 100)}%`);
      });
      const mb = saved.size_bytes / (1024 * 1024);
      toast.success(
        `Capítulo ${chap.number} salvo offline (${mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(saved.size_bytes / 1024)} KB`}).`,
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao baixar capítulo offline.');
    } finally {
      setDownloadingChapterId(null);
      setDownloadProgressLabel(null);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireReaderAuth('Entre com sua conta Google para comentar nesta obra.')) return;
    if (!commentText.trim() || !profile) return;

    setSubmittingComment(true);
    try {
      await yomiFirestore.createComment({
        seriesId: series.id,
        chapterId: null,
        username: profile.username,
        userAvatar: profile.avatar_url,
        content: commentText.trim(),
        isSpoiler,
      });
      setCommentText('');
      setIsSpoiler(false);
      await loadComments();
      toast.success('Comentário publicado!');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao enviar comentário.');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleReportComment = async (commentId: string) => {
    if (!requireReaderAuth('Entre com sua conta Google para denunciar comentários.') || !profile) return;
    try {
      await yomiFirestore.createReport({
        reporterUsername: profile.username,
        targetType: 'COMMENT',
        targetId: commentId,
        seriesId: series.id,
        reason: 'Conteúdo impróprio sinalizado por leitor',
      });
      toast.success('Denúncia enviada para a moderação.');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Falha ao enviar denúncia.');
    }
  };

  const handleToggleChapterRead = (chap: Chapter, currentlyRead: boolean) => {
    if (!requireReaderAuth('Entre com sua conta Google para marcar capítulos como lidos.')) return;
    yomiStorage.setChapterReadStatus({
      series_id: series.id,
      chapter_id: chap.id,
      totalPages: chap.pages_count || 1,
      read: !currentlyRead,
    });
    toast.success(!currentlyRead ? `Cap. ${chap.number} marcado como lido.` : `Cap. ${chap.number} marcado como não lido.`);
  };

  const statusLabel =
    series.status === 'FINALIZADO'
      ? 'Finalizado'
      : series.status === 'HIATO'
        ? 'Hiato'
        : 'Em lançamento';

  return (
    <div className="space-y-10 pb-20">
      <button
        type="button"
        onClick={onBack}
        className="link-editorial text-xs font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
      >
        <ArrowLeft size={14} /> Voltar ao catálogo
      </button>

      {/* Atmospheric Editorial Monograph Header */}
      <div className="relative overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8 flex flex-col md:flex-row gap-7">
        {series.cover_url && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            <img
              src={series.cover_url}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover blur-3xl opacity-18 scale-110"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[var(--color-surface)]/92 via-[var(--color-surface)]/86 to-[var(--color-surface)]/90" />
          </div>
        )}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 -top-14 w-64 h-64 rounded-full blur-3xl opacity-20"
          style={{ backgroundColor: getFormatMeta(resolveSeriesFormat(series)).dotColor }}
        />

        <div className="relative z-10 w-44 sm:w-48 aspect-[3/4] rounded-2xl overflow-hidden nanquim-book-frame bg-[var(--color-background)] border border-[var(--color-border)] shadow-[0_24px_44px_-22px_rgba(0,0,0,0.48)] dark:shadow-[0_24px_44px_-22px_rgba(0,0,0,0.95)] shrink-0 mx-auto md:mx-0">
          <EditorialCover
            title={series.title}
            author={series.author}
            genre={series.genres?.[0]}
            coverUrl={series.cover_url}
          />
        </div>

        <div className="relative z-10 flex-1 space-y-5 my-auto">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--color-gold)]">
              <span
                className={`px-1.5 py-0.5 rounded-[5px] border text-[9.5px] font-semibold tracking-[0.12em] ${getFormatMeta(resolveSeriesFormat(series)).badgeClass}`}
              >
                {getFormatMeta(resolveSeriesFormat(series)).shortLabel}
              </span>
              <span aria-hidden="true" className="text-[var(--color-text-muted)]">·</span>
              <span>{statusLabel}</span>
              <span aria-hidden="true" className="text-[var(--color-text-muted)]">·</span>
              <span className="text-[var(--color-text-muted)]">{series.language}</span>
              <span aria-hidden="true" className="text-[var(--color-text-muted)]">·</span>
              <span className="text-[var(--color-text-muted)]">{chapters.length} cap.</span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-semibold leading-[1.08] text-[var(--color-text)]">
              {series.title}
            </h1>

            <p className="text-xs sm:text-sm text-[var(--color-text-muted)]">
              <strong className="text-[var(--color-text)] font-medium">{series.author}</strong>
              {series.genres.length > 0 && ` · ${series.genres.join(' · ')}`}
            </p>
          </div>

          <p className="text-sm text-[var(--color-tagline)] leading-relaxed max-w-2xl">
            {series.synopsis}
          </p>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {primaryCta && (
              <button
                type="button"
                onClick={() => handleOpenChapter(primaryCta.chapter, primaryCta.page)}
                className="btn-yomi-primary px-6 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-[0.09em] inline-flex items-center gap-2 cursor-pointer"
              >
                <BookOpen size={15} />
                <span>{primaryCta.label}</span>
                {primaryCta.sublabel && (
                  <span className="font-mono text-[10px] opacity-85 normal-case tracking-normal px-1.5 py-0.5 rounded bg-black/25">
                    {primaryCta.sublabel}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleFavorite}
              className={`px-4 py-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all active:scale-[0.98] ${
                isFavorite
                  ? 'border-[var(--color-primary)]/60 bg-[var(--color-primary)]/14 text-[var(--color-primary)]'
                  : 'border-[var(--color-border-strong)] bg-[var(--color-surface-soft)] text-[var(--color-text)] hover:border-[var(--color-primary)]/60'
              }`}
            >
              <Heart
                key={isFavorite ? 'fav-on' : 'fav-off'}
                size={14}
                className={isFavorite ? 'fill-current animate-ink-stamp' : ''}
              />
              {isFavorite ? 'Favoritada' : 'Favoritar'}
            </button>

            <div className="inline-flex items-center gap-1.5">
              <BookmarkCheck size={14} className="text-[var(--color-text-muted)]" />
              <select
                aria-label="Status na biblioteca"
                value={libraryStatus}
                onChange={(e) => handleLibraryStatusChange(e.target.value)}
                className="text-xs px-3 py-2.5 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-background)]/80 text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)]"
              >
                <option value="">Adicionar à Biblioteca...</option>
                <option value="LENDO">Lendo</option>
                <option value="PLANEJO_LER">Planejo Ler</option>
                <option value="CONCLUIDO">Concluído</option>
              </select>
            </div>
          </div>

          {/* Series Reading Progress Bar */}
          {!isVisitor && chapters.length > 0 && resumeInfo.hasAnyProgress && (
            <div className="max-w-md space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[var(--color-text-muted)]">
                <span>
                  Progresso: <strong className="text-[var(--color-text)]">{resumeInfo.completedCount}</strong>/{chapters.length} cap. lidos
                </span>
                <span className="text-[var(--color-gold)] font-semibold">{resumeInfo.overallPercent}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[var(--color-surface-hover)] overflow-hidden">
                <div
                  className="h-full w-full origin-left bg-gradient-to-r from-[var(--color-primary)] to-[var(--color-gold)] transition-transform duration-300"
                  style={{ transform: `scaleX(${Math.max(0.03, resumeInfo.overallPercent / 100)})` }}
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-4 pt-3 border-t border-[var(--color-border)] text-xs text-[var(--color-text-muted)]">
            <div className="flex items-center gap-1">
              <span className="mr-1">Avaliação:</span>
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => void handleRate(star)}
                  className="p-0.5 cursor-pointer transition-transform hover:scale-110"
                  aria-label={`Avaliar com ${star} estrelas`}
                >
                  <Star
                    size={15}
                    className={
                      star <= (userRating || Math.round(series.rating_avg || 0))
                        ? 'text-[var(--color-gold)] fill-[var(--color-gold)]'
                        : 'text-white/20'
                    }
                  />
                </button>
              ))}
              <span className="font-mono ml-1.5 text-[var(--color-gold)]">
                {series.rating_avg ? series.rating_avg.toFixed(1) : '0.0'}
              </span>
              <span className="font-mono text-[var(--color-text-muted)]">
                ({series.rating_count || 0})
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Chapters Index List */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[var(--color-border)] pb-3">
          <div className="flex items-baseline gap-3">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-wide">
              Capítulos
            </h2>
            <span className="font-mono text-xs text-[var(--color-text-muted)] tabular-nums">
              {displayedChapters.length} de {chapters.length}
            </span>
          </div>

          {chapters.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {chapters.length > 5 && (
                <div className="relative">
                  <Search size={13} className="absolute left-2.5 top-2.5 text-[var(--color-text-muted)]" />
                  <input
                    type="text"
                    value={chapterQuery}
                    onChange={(e) => setChapterQuery(e.target.value)}
                    placeholder="Buscar cap..."
                    className="pl-7 pr-2.5 py-1.5 w-32 sm:w-36 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-xs text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-[var(--color-primary)]"
                  />
                </div>
              )}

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
                className="px-2.5 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-primary)]/55 text-[11px] font-medium text-[var(--color-text)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                title="Alternar ordem dos capítulos"
              >
                <ArrowUpDown size={12} className="text-[var(--color-gold)]" />
                {chapterSort === 'ASC' ? 'Primeiros' : 'Mais recentes'}
              </button>
            </div>
          )}
        </div>

        {chapters.length === 0 ? (
          <div className="py-12 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/60 text-center space-y-1.5">
            <span className="font-jp text-xl text-[var(--color-primary)]/45 block">章</span>
            <p className="text-xs text-[var(--color-text-muted)]">
              Nenhum capítulo publicado para esta obra ainda.
            </p>
          </div>
        ) : displayedChapters.length === 0 ? (
          <div className="py-10 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/45 text-center space-y-1">
            <p className="text-xs text-[var(--color-text-muted)]">
              Nenhum capítulo corresponde ao filtro atual.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--color-border)] border-y border-[var(--color-border)]">
            {displayedChapters.map((chap) => {
              const isOffline = yomiStorage
                .getOfflineChapters()
                .some((o) => o.chapter_id === chap.id);
              const prog = progressMap.get(chap.id);
              const isRead = resumeInfo.completedChapterIds.has(chap.id);
              const inProgress = Boolean(prog && !isRead && (prog.page > 1 || prog.percentage > 0));
              const startPage = inProgress ? Math.max(1, prog?.page || 1) : 1;

              const isSubscriberOnly = chap.access_tier === 'SUBSCRIBER';
              const isLocked = !canReadChapterClient(chap, entitlement, canReadDrafts);

              return (
                <div
                  key={chap.id}
                  className={`py-3.5 px-2 flex items-center justify-between gap-3 hover:bg-white/[0.025] transition-colors ${
                    isRead ? 'opacity-70 hover:opacity-100' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleToggleChapterRead(chap, isRead)}
                    title={isRead ? 'Marcar como não lido' : 'Marcar como lido'}
                    className={`p-1 rounded-full cursor-pointer transition-colors shrink-0 ${
                      isRead
                        ? 'text-emerald-400 hover:text-emerald-300'
                        : 'text-[var(--color-text-muted)]/60 hover:text-[var(--color-gold)]'
                    }`}
                  >
                    {isRead ? (
                      <CheckCircle2 key="read" size={17} className="animate-ink-stamp" />
                    ) : (
                      <Circle key="unread" size={17} />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenChapter(chap, startPage)}
                    className="flex-1 text-left min-w-0 flex items-center gap-3.5 cursor-pointer group"
                  >
                    <span className="font-mono text-sm font-medium text-[var(--color-gold)]/90 w-9 shrink-0 tabular-nums">
                      {String(chap.number).padStart(2, '0')}
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="font-display text-lg font-semibold truncate text-[var(--color-text)] group-hover:text-[var(--color-primary)] transition-colors flex items-center gap-2">
                        <span className="truncate">{chap.title || `Capítulo ${chap.number}`}</span>
                        {isSubscriberOnly && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--color-gold-soft)] border border-[var(--color-gold)]/35 font-mono text-[9.5px] font-semibold tracking-wider text-[var(--color-gold)] shrink-0">
                            <Lock size={9} />
                            ASSINANTES
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-[var(--color-text-muted)] flex flex-wrap items-center gap-2">
                        <span>{chap.pages_count} páginas</span>
                        {!chap.published && <span className="text-amber-300">· Rascunho</span>}
                        {inProgress && prog && (
                          <span className="text-[var(--color-primary)]">
                            · Pág. {prog.page} ({prog.percentage}%)
                          </span>
                        )}
                        {isRead && <span className="text-emerald-400">· Lido</span>}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={downloadingChapterId === chap.id}
                    onClick={() => void handleDownloadOffline(chap)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors ${
                      isLocked
                        ? 'border-[var(--color-gold)]/35 bg-[var(--color-gold-soft)] text-[var(--color-gold)]'
                        : isOffline
                          ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                          : 'border-[var(--color-border)] hover:border-[var(--color-primary)]/55 text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                    }`}
                  >
                    {isLocked ? (
                      <Lock size={13} />
                    ) : isOffline ? (
                      <Check size={13} />
                    ) : (
                      <Download size={13} />
                    )}
                    <span className="hidden sm:inline">
                      {isLocked
                        ? 'Bloqueado'
                        : downloadingChapterId === chap.id
                          ? downloadProgressLabel || 'Baixando...'
                          : isOffline
                            ? 'Offline'
                            : 'Baixar'}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Community Comments */}
      <section className="space-y-5">
        <div className="flex items-end justify-between border-b border-[var(--color-border)] pb-3">
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-wide flex items-center gap-2.5">
            <MessageSquare size={19} className="text-[var(--color-primary)]" />
            Comentários
          </h2>
          <span className="font-mono text-xs text-[var(--color-text-muted)] tabular-nums">
            {comments.length}
          </span>
        </div>

        <form
          onSubmit={handlePostComment}
          className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/80 p-4 sm:p-5 space-y-3"
        >
          <textarea
            rows={3}
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder={
              isVisitor
                ? 'Entre com sua conta Google verificada para comentar nesta obra...'
                : 'Compartilhe sua impressão sobre esta obra...'
            }
            maxLength={1000}
            className="w-full text-sm p-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)]/75 focus:outline-none focus:border-[var(--color-primary)]/65 resize-none"
          />
          <div className="flex items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--color-text-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={isSpoiler}
                onChange={(e) => setIsSpoiler(e.target.checked)}
                className="accent-[var(--color-primary)]"
              />
              Marcar como spoiler
            </label>
            <button
              type="submit"
              disabled={submittingComment}
              className="btn-yomi-primary px-5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Send size={13} />
              {submittingComment ? 'Enviando...' : 'Publicar'}
            </button>
          </div>
        </form>

        <div className="divide-y divide-[var(--color-border)]">
          {comments.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)] py-6 text-center">
              Nenhum comentário ainda. Seja o primeiro leitor a comentar!
            </p>
          ) : (
            comments.map((cmt) => (
              <div key={cmt.id} className="py-4 px-1 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {cmt.user_avatar ? (
                      <img
                        src={cmt.user_avatar}
                        alt={cmt.username}
                        referrerPolicy="no-referrer"
                        className="w-7 h-7 rounded-lg object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[var(--color-manhwa)] to-[var(--color-primary)] flex items-center justify-center text-[11px] font-bold text-white shrink-0">
                        {cmt.username[0]?.toUpperCase() || 'Y'}
                      </div>
                    )}
                    <span className="text-xs font-mono font-medium truncate text-[var(--color-text)]">
                      @{cmt.username}
                    </span>
                    <span aria-hidden="true" className="text-[var(--color-text-muted)] opacity-40">
                      ·
                    </span>
                    <span className="font-mono text-[10.5px] text-[var(--color-text-muted)]">
                      {new Date(cmt.created_at).toLocaleDateString('pt-BR')}
                    </span>
                    {cmt.status !== 'VISIBLE' && (
                      <span className="font-mono text-[10px] text-[var(--color-gold)]">{cmt.status}</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleReportComment(cmt.id)}
                      className="text-[var(--color-text-muted)] hover:text-[var(--color-gold)] cursor-pointer p-1"
                      title="Denunciar"
                    >
                      <Flag size={13} />
                    </button>
                    {canModerate && (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            await yomiFirestore.moderateComment(
                              cmt.id,
                              cmt.status === 'HIDDEN' ? 'VISIBLE' : 'HIDDEN',
                            );
                            await loadComments();
                          }}
                          className="text-[var(--color-text-muted)] hover:text-amber-300 cursor-pointer p-1"
                          title="Ocultar/Exibir"
                        >
                          <EyeOff size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await yomiFirestore.deleteComment(cmt.id);
                            await loadComments();
                          }}
                          className="text-rose-400 hover:text-rose-300 cursor-pointer p-1"
                          title="Excluir"
                        >
                          <Trash2 size={13} />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <p className="text-sm text-[var(--color-tagline)] leading-relaxed pl-9">
                  {cmt.is_spoiler && (
                    <span className="font-mono text-[10px] text-[var(--color-gold)] uppercase tracking-wider mr-2">
                      Spoiler
                    </span>
                  )}
                  {cmt.content}
                </p>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
