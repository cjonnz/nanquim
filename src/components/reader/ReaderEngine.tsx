import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Bookmark,
  StickyNote,
  Timer,
  ZoomIn,
  ZoomOut,
  X,
  Trash2,
  Loader2,
  AlertCircle,
  List,
  CheckCircle2,
  RotateCcw,
  MessageSquare,
  ArrowRight,
  Lock,
} from 'lucide-react';
import { Chapter, ChapterPage, ReadingMode, Series } from '../../types';
import { yomiStorage } from '../../services/storage';
import { yomiFirestore } from '../../services/yomiFirestore';
import { canReadChapterClient, getUserEntitlement } from '../../services/entitlements';
import { getShowcaseChapterPages, isShowcaseId } from '../../data/showcaseCatalog';
import { useAuth } from '../../hooks/useAuth';
import {
  getDefaultReadingModeForFormat,
  getFormatMeta,
  resolveSeriesFormat,
} from '../../utils/seriesFormat';
import { ReaderModeSelector } from './ReaderModeSelector';
import { ChapterCommentsSection } from './ChapterCommentsSection';
import { toast } from '../ui/toaster';

interface ReaderEngineProps {
  seriesId: string;
  chapterId: string;
  initialPage?: number;
  onExit: () => void;
  onChangeChapter: (chapterId: string) => void;
  onRequireAuth?: () => void;
}

const PRELOAD_AHEAD = 3;
const AUTO_HIDE_MS = 3600;

export const ReaderEngine: React.FC<ReaderEngineProps> = ({
  seriesId,
  chapterId,
  initialPage = 1,
  onExit,
  onChangeChapter,
  onRequireAuth,
}) => {
  const { user, isVisitor, canManageCatalog } = useAuth();
  const prefersReduced = useReducedMotion();

  const [series, setSeries] = useState<Series | undefined>(() =>
    yomiStorage.getSeriesById(seriesId),
  );
  const [chapters, setChapters] = useState<Chapter[]>(() =>
    yomiStorage.getChaptersBySeries(seriesId),
  );
  const currentChapter = useMemo(
    () => chapters.find((c) => c.id === chapterId) || yomiStorage.getChapterById(chapterId),
    [chapters, chapterId],
  );

  const seriesFormat = useMemo(() => resolveSeriesFormat(series), [series]);
  const formatMeta = useMemo(() => getFormatMeta(seriesFormat), [seriesFormat]);

  const [pages, setPages] = useState<ChapterPage[]>([]);
  const [loadingPages, setLoadingPages] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lockedForSubscription, setLockedForSubscription] = useState(false);

  const [currentPage, setCurrentPage] = useState(Math.max(1, initialPage));
  const [pageDirection, setPageDirection] = useState<1 | -1>(1);
  const userChoseModeRef = useRef(false);
  const [mode, setMode] = useState<ReadingMode>(() => {
    const initialSeries = yomiStorage.getSeriesById(seriesId);
    return getDefaultReadingModeForFormat(resolveSeriesFormat(initialSeries));
  });
  const [zoom, setZoom] = useState(100);
  const [scrollPosition, setScrollPosition] = useState(0);
  const [readerSurface, setReaderSurface] = useState<'NOITE' | 'GRAFITE' | 'PAPEL'>(() => {
    try {
      const saved = window.localStorage.getItem('nanquim_reader_surface');
      if (saved === 'NOITE' || saved === 'GRAFITE' || saved === 'PAPEL') return saved;
    } catch {
      // ignore storage errors
    }
    return 'NOITE';
  });

  const handleChangeSurface = useCallback((next: 'NOITE' | 'GRAFITE' | 'PAPEL') => {
    setReaderSurface(next);
    try {
      window.localStorage.setItem('nanquim_reader_surface', next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const surfaceClass =
    readerSurface === 'PAPEL'
      ? 'bg-[#EDE6D8] text-[#171614]'
      : readerSurface === 'GRAFITE'
        ? 'bg-[#1B1D22] text-[#F2EFE9]'
        : 'bg-[#090A0D] text-[#F2EFE9]';

  // Auto-hide immersive reader chrome
  const [barsVisible, setBarsVisible] = useState(true);
  const [chapterMenuOpen, setChapterMenuOpen] = useState(false);
  const hideTimerRef = useRef<number | null>(null);

  // Page preloading queue state
  const preloadedSetRef = useRef<Set<string>>(new Set());

  // Private page notes state
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [hasCurrentNote, setHasCurrentNote] = useState(false);

  // Bookmark state
  const [isBookmarked, setIsBookmarked] = useState(false);

  // Time Spent Reading tracker state
  const [readingSeconds, setReadingSeconds] = useState(0);
  const [milestoneBadgeMinutes, setMilestoneBadgeMinutes] = useState<number | null>(null);
  const loggedSecondsRef = useRef(0);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const commentsSectionRef = useRef<HTMLDivElement>(null);

  // Keep series metadata synced if catalog finishes loading after entering reader
  useEffect(() => {
    const syncSeries = () => {
      const found = yomiStorage.getSeriesById(seriesId);
      if (found) {
        setSeries(found);
        if (!userChoseModeRef.current) {
          setMode(getDefaultReadingModeForFormat(resolveSeriesFormat(found)));
        }
      }
    };
    const unsub = yomiStorage.subscribe(syncSeries);
    syncSeries();
    return () => unsub();
  }, [seriesId]);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleHideBars = useCallback(() => {
    clearHideTimer();
    if (noteOpen || chapterMenuOpen || loadingPages || pages.length === 0) return;
    hideTimerRef.current = window.setTimeout(() => {
      setBarsVisible(false);
    }, AUTO_HIDE_MS);
  }, [clearHideTimer, noteOpen, chapterMenuOpen, loadingPages, pages.length]);

  const revealBars = useCallback(
    (autoHide = true) => {
      setBarsVisible(true);
      if (autoHide) {
        scheduleHideBars();
      } else {
        clearHideTimer();
      }
    },
    [scheduleHideBars, clearHideTimer],
  );

  // Keep bars visible whenever note/chapter menu opens or chapter is loading/empty
  useEffect(() => {
    if (noteOpen || chapterMenuOpen || loadingPages || pages.length === 0 || Boolean(loadError)) {
      setBarsVisible(true);
      clearHideTimer();
      return;
    }
    scheduleHideBars();
    return () => clearHideTimer();
  }, [noteOpen, chapterMenuOpen, loadingPages, pages.length, loadError, scheduleHideBars, clearHideTimer]);

  // Reset manual mode flag only when switching to a different series
  useEffect(() => {
    userChoseModeRef.current = false;
    const found = yomiStorage.getSeriesById(seriesId);
    setMode(getDefaultReadingModeForFormat(resolveSeriesFormat(found)));
  }, [seriesId]);

  // Ensure chapter list & real pages load from Firestore (with Cache Storage offline fallback)
  useEffect(() => {
    let active = true;
    let revokeOfflineUrls: (() => void) | null = null;
    setLoadingPages(true);
    setLoadError(null);
    setLockedForSubscription(false);
    setPages([]);
    setCurrentPage(Math.max(1, initialPage));
    setScrollPosition(0);
    preloadedSetRef.current.clear();

    void yomiStorage.syncSeriesChapters(seriesId, canManageCatalog).then((list) => {
      if (active) setChapters(list);
    });

    const fetchPages = async () => {
      try {
        if (isShowcaseId(chapterId)) {
          const demoPages = getShowcaseChapterPages(chapterId);
          if (active) {
            setPages(demoPages);
          }
          return;
        }

        const chapterMeta = yomiStorage.getChapterById(chapterId);
        if (chapterMeta && chapterMeta.access_tier === 'SUBSCRIBER' && !canManageCatalog) {
          const ent = user?.uid ? await getUserEntitlement(user.uid) : null;
          if (!canReadChapterClient(chapterMeta, ent, canManageCatalog)) {
            if (active) {
              setLockedForSubscription(true);
              setLoadingPages(false);
            }
            return;
          }
        }

        if (!navigator.onLine) {
          const resolvedOffline = await yomiStorage.resolveOfflinePagesWithBlobs(chapterId);
          if (resolvedOffline && active) {
            revokeOfflineUrls = resolvedOffline.revoke;
            setPages(resolvedOffline.pages);
            return;
          }
        }

        const remotePages = await yomiFirestore.getChapterPages(chapterId);
        if (active) {
          if (remotePages.length > 0) {
            setPages(remotePages);
          } else {
            const resolvedOffline = await yomiStorage.resolveOfflinePagesWithBlobs(chapterId);
            if (resolvedOffline) {
              revokeOfflineUrls = resolvedOffline.revoke;
              setPages(resolvedOffline.pages);
            } else {
              setPages([]);
            }
          }
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : '';
        if (message.toLowerCase().includes('permission') && !canManageCatalog) {
          const chapterMeta = yomiStorage.getChapterById(chapterId);
          if (chapterMeta?.access_tier === 'SUBSCRIBER' && active) {
            setLockedForSubscription(true);
            return;
          }
        }
        const resolvedOffline = await yomiStorage.resolveOfflinePagesWithBlobs(chapterId);
        if (resolvedOffline && active) {
          revokeOfflineUrls = resolvedOffline.revoke;
          setPages(resolvedOffline.pages);
        } else if (active) {
          setLoadError(
            err instanceof Error
              ? err.message
              : 'Não foi possível carregar as páginas deste capítulo.',
          );
        }
      } finally {
        if (active) setLoadingPages(false);
      }
    };

    void fetchPages();
    return () => {
      active = false;
      revokeOfflineUrls?.();
    };
  }, [seriesId, chapterId, initialPage, canManageCatalog, user?.uid]);

  // Smart preload: next 3 pages + previous page for instant forward/backward flips
  useEffect(() => {
    if (pages.length === 0) return;
    const targets: (ChapterPage | undefined)[] = [pages[currentPage - 2]];
    for (let offset = 1; offset <= PRELOAD_AHEAD; offset++) {
      targets.push(pages[currentPage - 1 + offset]);
    }
    targets.forEach((target) => {
      const url = target?.image_url;
      if (!url || preloadedSetRef.current.has(url)) return;
      preloadedSetRef.current.add(url);
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
    });
  }, [currentPage, pages]);

  // Sync bookmark & private note state for current page
  useEffect(() => {
    const uid = user?.uid;
    const existingNote = yomiStorage.getPageNoteForPage(chapterId, currentPage, uid);
    setNoteDraft(existingNote?.text || '');
    setHasCurrentNote(Boolean(existingNote));

    const bms = yomiStorage.getBookmarks(chapterId);
    setIsBookmarked(bms.some((b) => b.page_number === currentPage));
  }, [chapterId, currentPage, user?.uid]);

  // Internal reading time tracker & milestone badge
  useEffect(() => {
    if (isVisitor || loadingPages || pages.length === 0) return;
    const timer = setInterval(() => {
      setReadingSeconds((prev) => {
        const next = prev + 1;
        if (next % 15 === 0) {
          yomiStorage.logReadingTime(15, user?.uid);
          loggedSecondsRef.current += 15;
        }
        const mins = Math.floor(next / 60);
        if (next % 60 === 0 && [1, 5, 10, 15, 30, 60].includes(mins)) {
          setMilestoneBadgeMinutes(mins);
        }
        return next;
      });
    }, 1000);

    return () => {
      clearInterval(timer);
    };
  }, [isVisitor, loadingPages, pages.length, user?.uid]);

  // Save reading progress whenever page/mode changes & flush to Firestore on completion or unmount
  const flushProgress = useCallback(
    (immediateFirestore: boolean) => {
      if (isVisitor || pages.length === 0) return;
      yomiStorage.saveReadingProgress({
        series_id: seriesId,
        chapter_id: chapterId,
        page: currentPage,
        totalPages: pages.length,
        scroll_position: scrollPosition,
        reading_mode: mode,
        immediateFirestore,
      });
    },
    [isVisitor, pages.length, seriesId, chapterId, currentPage, scrollPosition, mode],
  );

  useEffect(() => {
    if (pages.length === 0) return;
    const reachedEnd = currentPage >= pages.length;
    flushProgress(reachedEnd);
  }, [currentPage, pages.length, flushProgress]);

  useEffect(() => {
    return () => {
      const leftover = readingSeconds - loggedSecondsRef.current;
      if (leftover > 0 && !isVisitor) {
        yomiStorage.logReadingTime(leftover, user?.uid);
      }
      flushProgress(true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterId]);

  const totalPages = pages.length;
  const stepSize = mode === 'DOUBLE_PAGE' ? 2 : 1;

  const goNext = useCallback(() => {
    if (totalPages === 0) return;
    setPageDirection(1);
    setCurrentPage((p) => {
      const next = Math.min(totalPages, p + stepSize);
      if (next !== p && scrollContainerRef.current && mode !== 'WEBTOON') {
        scrollContainerRef.current.scrollTo({ top: 0, behavior: 'auto' });
      }
      return next;
    });
  }, [totalPages, stepSize, mode]);

  const goPrev = useCallback(() => {
    if (totalPages === 0) return;
    setPageDirection(-1);
    setCurrentPage((p) => {
      const prev = Math.max(1, p - stepSize);
      if (prev !== p && scrollContainerRef.current && mode !== 'WEBTOON') {
        scrollContainerRef.current.scrollTo({ top: 0, behavior: 'auto' });
      }
      return prev;
    });
  }, [totalPages, stepSize, mode]);

  // Keyboard navigation
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'TEXTAREA' || tag === 'INPUT') return;
      if (e.key === 'Escape') {
        flushProgress(true);
        onExit();
      } else if (e.key === 'ArrowRight') {
        if (mode === 'RTL') goPrev();
        else goNext();
      } else if (e.key === 'ArrowLeft') {
        if (mode === 'RTL') goNext();
        else goPrev();
      } else if (e.key.toLowerCase() === 'n') {
        setNoteOpen((v) => !v);
      } else if (e.key.toLowerCase() === 'h') {
        setBarsVisible((v) => {
          const next = !v;
          if (next) scheduleHideBars();
          else clearHideTimer();
          return next;
        });
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mode, goNext, goPrev, onExit, flushProgress, scheduleHideBars, clearHideTimer]);

  const handleSaveNote = () => {
    if (!noteDraft.trim()) {
      yomiStorage.deletePageNote(chapterId, currentPage, user?.uid);
      setHasCurrentNote(false);
      toast.info('Anotação removida.');
      return;
    }
    yomiStorage.savePageNote({
      seriesId,
      chapterId,
      chapterNumber: currentChapter?.number,
      pageNumber: currentPage,
      text: noteDraft.trim(),
      userId: user?.uid,
    });
    setHasCurrentNote(true);
    toast.success(`Anotação privada salva na página ${currentPage}.`);
    setNoteOpen(false);
  };

  const handleToggleBookmark = () => {
    if (isVisitor) {
      onRequireAuth?.();
      return;
    }
    const added = yomiStorage.toggleBookmark({
      seriesId,
      seriesTitle: series?.title,
      chapterId,
      chapterNumber: currentChapter?.number || 1,
      pageNumber: currentPage,
    });
    setIsBookmarked(added);
    toast.success(added ? `Página ${currentPage} marcada!` : 'Marcador removido.');
  };

  const handleZoneTap = (zone: 'LEFT' | 'CENTER' | 'RIGHT') => {
    if (zone === 'CENTER') {
      if (barsVisible) {
        clearHideTimer();
        setBarsVisible(false);
      } else {
        revealBars(true);
      }
      return;
    }
    if (mode === 'RTL') {
      if (zone === 'LEFT') goNext();
      else goPrev();
    } else {
      if (zone === 'LEFT') goPrev();
      else goNext();
    }
  };

  const handleMouseMoveEdge = (e: React.MouseEvent<HTMLDivElement>) => {
    if (noteOpen || chapterMenuOpen) return;
    if (e.clientY <= 76 || e.clientY >= window.innerHeight - 90) {
      revealBars(false);
    } else if (barsVisible && hideTimerRef.current === null && !loadingPages && pages.length > 0) {
      scheduleHideBars();
    }
  };

  const chapterIdx = chapters.findIndex((c) => c.id === chapterId);
  const prevChapter = chapterIdx > 0 ? chapters[chapterIdx - 1] : null;
  const nextChapter =
    chapterIdx >= 0 && chapterIdx < chapters.length - 1 ? chapters[chapterIdx + 1] : null;
  const pagesRemaining = Math.max(0, totalPages - currentPage);
  const estimatedMinutesLeft = Math.max(1, Math.ceil(pagesRemaining * 0.4));
  const progressRatio = totalPages > 0 ? Math.min(1, Math.max(0, currentPage / totalPages)) : 0;

  const visiblePages = useMemo(() => {
    if (pages.length === 0) return [];
    if (mode === 'WEBTOON') return pages;
    if (mode === 'DOUBLE_PAGE') {
      const first = pages[currentPage - 1];
      const second = pages[currentPage];
      return second ? [first, second] : first ? [first] : [];
    }
    const single = pages[currentPage - 1];
    return single ? [single] : [];
  }, [pages, mode, currentPage]);

  const pageSlideOffset = prefersReduced ? 0 : pageDirection * (mode === 'RTL' ? -18 : 18);
  const barTransition = prefersReduced
    ? { duration: 0 }
    : { duration: 0.22, ease: [0.22, 1, 0.36, 1] as const };

  return (
    <div
      className={`fixed inset-0 z-40 overflow-hidden transition-colors duration-200 ${surfaceClass}`}
      onMouseMove={handleMouseMoveEdge}
    >
      {/* Always-visible minimal crimson-gold reading progress line at viewport edge */}
      <div className="fixed top-0 left-0 right-0 z-[60] h-[2.5px] bg-white/[0.06] pointer-events-none">
        <div
          className="h-full w-full origin-left bg-gradient-to-r from-[#E53935] via-[#FF6F60] to-[#D9A441] transition-transform duration-300 motion-reduce:transition-none"
          style={{ transform: `scaleX(${progressRatio})` }}
        />
      </div>

      {/* Auto-hiding Top Reader Toolbar */}
      <motion.header
        initial={false}
        animate={{ y: barsVisible ? 0 : '-105%', opacity: barsVisible ? 1 : 0 }}
        transition={barTransition}
        onMouseEnter={() => clearHideTimer()}
        onMouseLeave={() => scheduleHideBars()}
        className="fixed top-0 left-0 right-0 z-50 px-4 py-2.5 bg-[#101114]/94 text-[#F2EFE9] backdrop-blur-xl border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              flushProgress(true);
              onExit();
            }}
            className="p-2 rounded-xl border border-white/10 bg-white/[0.03] hover:border-[#E53935]/60 text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ArrowLeft size={15} />
            <span className="hidden sm:inline">Sair</span>
          </button>

          <img
            src="/assets/brand/symbol/nanquim-symbol.svg"
            alt="NANQUIM"
            className="hidden sm:block w-7 h-7 rounded-lg shrink-0 opacity-90 border border-white/10"
          />

          <button
            type="button"
            onClick={() => setChapterMenuOpen((v) => !v)}
            className={`min-w-0 text-left px-2.5 py-1.5 -ml-1 rounded-xl border transition-colors cursor-pointer ${
              chapterMenuOpen
                ? 'border-[#E53935]/60 bg-[#E53935]/12'
                : 'border-transparent hover:border-white/10 hover:bg-white/[0.04]'
            }`}
            title="Abrir lista de capítulos"
          >
            <h2 className="font-display text-base font-semibold truncate leading-tight flex items-center gap-1.5">
              <span className="truncate">{series?.title || 'Leitor NANQUIM'}</span>
              <List size={14} className="shrink-0 text-[#D9A441]" />
            </h2>
            <p className="font-mono text-[10.5px] text-[var(--color-text-muted)] truncate tabular-nums flex items-center gap-1.5">
              <span
                className="inline-block w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: formatMeta.dotColor }}
              />
              <span>{formatMeta.shortLabel}</span>
              <span>·</span>
              <span>
                Cap. {String(currentChapter?.number ?? 1).padStart(2, '0')}
                {currentChapter?.title ? ` — ${currentChapter.title}` : ''}
              </span>
            </p>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ReaderModeSelector
            mode={mode}
            onChange={(m) => {
              userChoseModeRef.current = true;
              setMode(m);
              yomiStorage.setDefaultReadingMode(m);
            }}
          />

          <div className="hidden md:inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-[#22252E] border border-[var(--color-border)] text-xs">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(60, z - 15))}
              className="p-1 hover:text-[var(--color-primary)] cursor-pointer"
              title="Diminuir zoom"
            >
              <ZoomOut size={14} />
            </button>
            <span className="font-mono text-[11px] w-10 text-center">{zoom}%</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(180, z + 15))}
              className="p-1 hover:text-[var(--color-primary)] cursor-pointer"
              title="Aumentar zoom"
            >
              <ZoomIn size={14} />
            </button>
          </div>

          {/* Reading surface mood: Noite / Grafite / Papel */}
          <div
            role="group"
            aria-label="Cor de fundo do leitor"
            className="hidden sm:inline-flex items-center gap-1.5 px-2 py-1.5 rounded-xl bg-[#22252E] border border-white/10"
          >
            {([
              { id: 'NOITE', label: 'Noite', swatch: '#090A0D' },
              { id: 'GRAFITE', label: 'Grafite', swatch: '#272A32' },
              { id: 'PAPEL', label: 'Papel', swatch: '#EDE6D8' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleChangeSurface(opt.id)}
                title={`Fundo ${opt.label}`}
                aria-label={`Fundo ${opt.label}`}
                className={`w-4 h-4 rounded-full border transition-transform cursor-pointer ${
                  readerSurface === opt.id
                    ? 'border-[#E53935] scale-110 ring-1 ring-[#E53935]/70'
                    : 'border-white/25 hover:scale-105'
                }`}
                style={{ backgroundColor: opt.swatch }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={handleToggleBookmark}
            className={`p-2 rounded-xl border text-xs cursor-pointer transition-colors ${
              isBookmarked
                ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/20 text-[var(--color-primary)]'
                : 'border-[var(--color-border)] hover:border-[var(--color-primary)]'
            }`}
            title="Marcar página"
          >
            <Bookmark size={15} className={isBookmarked ? 'fill-current' : ''} />
          </button>

          <button
            type="button"
            onClick={() => setNoteOpen((v) => !v)}
            className={`px-3 py-2 rounded-xl border text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              hasCurrentNote || noteOpen
                ? 'border-[#D9A441] bg-[#D9A441]/15 text-[#D9A441]'
                : 'border-[var(--color-border)] hover:border-[#D9A441]'
            }`}
            title="Anotação privada nesta página (N)"
          >
            <StickyNote size={14} />
            <span className="hidden sm:inline">Nota</span>
          </button>
        </div>
      </motion.header>

      {/* Time Spent Reading Milestone Toast Banner */}
      <AnimatePresence>
        {milestoneBadgeMinutes !== null && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={barTransition}
            className="fixed top-16 left-1/2 -translate-x-1/2 z-50 rounded-full bg-[#181A20]/95 border border-[#D9A441]/50 px-4 py-1.5 flex items-center gap-2.5 text-xs shadow-xl backdrop-blur-md"
          >
            <Timer size={13} className="text-[#D9A441]" />
            <span className="font-medium text-[#F2EFE9]">
              {milestoneBadgeMinutes}{' '}
              {milestoneBadgeMinutes === 1 ? 'minuto lendo' : 'minutos lendo'} no NANQUIM
            </span>
            <button
              type="button"
              onClick={() => setMilestoneBadgeMinutes(null)}
              className="text-[var(--color-text-muted)] hover:text-white cursor-pointer"
              aria-label="Fechar aviso"
            >
              <X size={13} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Immersive Viewport */}
      <div
        ref={scrollContainerRef}
        onScroll={(e) => {
          if (mode !== 'WEBTOON' || pages.length === 0) return;
          const el = e.currentTarget;
          const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
          const ratio = Math.min(1, Math.max(0, el.scrollTop / maxScroll));
          setScrollPosition(ratio);
          const estimatedPage = Math.min(
            pages.length,
            Math.max(1, Math.round(ratio * (pages.length - 1)) + 1),
          );
          if (estimatedPage !== currentPage) setCurrentPage(estimatedPage);
        }}
        className="w-full h-full overflow-y-auto flex flex-col items-center px-3 pt-16 pb-24 relative"
      >
        {loadingPages ? (
          <div className="my-auto flex flex-col items-center gap-3 text-xs text-[var(--color-text-muted)]">
            <Loader2 size={28} className="animate-spin text-[var(--color-primary)]" />
            <span>Carregando páginas do capítulo...</span>
          </div>
        ) : lockedForSubscription ? (
          <div className="my-auto max-w-md text-center space-y-4 p-7 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-gold)]/35 shadow-xl">
            <div className="w-12 h-12 mx-auto rounded-full bg-[var(--color-gold-soft)] border border-[var(--color-gold)]/35 flex items-center justify-center text-[var(--color-gold)]">
              <Lock size={20} />
            </div>
            <div className="space-y-1.5">
              <p className="font-display text-xl font-semibold text-[var(--color-text)]">
                Capítulo exclusivo para assinantes
              </p>
              <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
                O acesso a este capítulo é validado nas regras de segurança do servidor. A ativação
                de planos e pagamentos será liberada em uma etapa futura.
              </p>
            </div>
            <button
              type="button"
              onClick={onExit}
              className="px-4 py-2 rounded-xl border border-[var(--color-border-strong)] text-xs font-medium text-[var(--color-text)] hover:border-[var(--color-primary)] cursor-pointer"
            >
              Voltar para a obra
            </button>
          </div>
        ) : loadError ? (
          <div className="my-auto max-w-md text-center space-y-3 p-6 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)]">
            <AlertCircle size={28} className="mx-auto text-rose-400" />
            <p className="text-xs text-rose-200">{loadError}</p>
          </div>
        ) : pages.length === 0 ? (
          <div className="my-auto max-w-md text-center space-y-3 p-6 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)]">
            <p className="font-display text-base font-bold">Capítulo sem páginas carregadas</p>
            <p className="text-xs text-[var(--color-text-muted)]">
              As páginas deste capítulo ainda não foram enviadas ao Firebase Storage pelo painel editorial.
            </p>
          </div>
        ) : mode === 'WEBTOON' ? (
          <div
            onClick={() => {
              if (barsVisible) {
                clearHideTimer();
                setBarsVisible(false);
              } else {
                revealBars(true);
              }
            }}
            className="w-full flex flex-col items-center gap-1 cursor-pointer"
            style={{ maxWidth: `${Math.round((zoom / 100) * 920)}px` }}
          >
            {visiblePages.map((pg) => (
              <img
                key={pg.page_number}
                src={pg.image_url}
                alt={`Página ${pg.page_number}`}
                className="w-full h-auto select-none bg-[#101114] shadow-2xl"
                loading={pg.page_number <= 3 ? 'eager' : 'lazy'}
              />
            ))}
          </div>
        ) : (
          <div
            className="relative w-full flex justify-center items-start min-h-[70vh]"
            style={{ maxWidth: `${Math.round((zoom / 100) * 920)}px` }}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${chapterId}-${currentPage}-${mode}`}
                initial={{ opacity: 0, x: pageSlideOffset }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -pageSlideOffset }}
                transition={
                  prefersReduced ? { duration: 0 } : { duration: 0.18, ease: [0.22, 1, 0.36, 1] }
                }
                className={`w-full flex ${
                  mode === 'DOUBLE_PAGE'
                    ? 'flex-row justify-center items-start gap-3 flex-wrap'
                    : 'flex-col items-center'
                }`}
              >
                {visiblePages.map((pg) => (
                  <img
                    key={pg.page_number}
                    src={pg.image_url}
                    alt={`Página ${pg.page_number}`}
                    className={`rounded-lg shadow-2xl select-none bg-[#101114] ${
                      mode === 'DOUBLE_PAGE' ? 'max-w-[48%] h-auto' : 'w-full h-auto'
                    }`}
                  />
                ))}
              </motion.div>
            </AnimatePresence>

            {/* Ergonomic invisible side tap zones (RTL / LTR aware) + center bar toggle */}
            <div className="absolute inset-0 flex z-10 pointer-events-auto">
              <button
                type="button"
                onClick={() => handleZoneTap('LEFT')}
                aria-label={mode === 'RTL' ? 'Próxima página' : 'Página anterior'}
                className="group w-[28%] h-full cursor-pointer flex items-center justify-start pl-3 focus:outline-none"
              >
                <span className="hidden md:flex w-9 h-9 rounded-full bg-black/55 border border-white/15 items-center justify-center text-white/80 opacity-0 group-hover:opacity-100 transition-opacity">
                  <ChevronLeft size={18} />
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleZoneTap('CENTER')}
                aria-label={barsVisible ? 'Ocultar controles' : 'Mostrar controles'}
                className="w-[44%] h-full cursor-pointer focus:outline-none"
              />
              <button
                type="button"
                onClick={() => handleZoneTap('RIGHT')}
                aria-label={mode === 'RTL' ? 'Página anterior' : 'Próxima página'}
                className="group w-[28%] h-full cursor-pointer flex items-center justify-end pr-3 focus:outline-none"
              >
                <span className="hidden md:flex w-9 h-9 rounded-full bg-black/55 border border-white/15 items-center justify-center text-white/80 opacity-0 group-hover:opacity-100 transition-opacity">
                  <ChevronRight size={18} />
                </span>
              </button>
            </div>
          </div>
        )}

        {/* End-of-Chapter Card */}
        {pages.length > 0 && (mode === 'WEBTOON' || currentPage >= totalPages) && (
          <div className="w-full max-w-2xl mt-12 relative z-20 rounded-2xl border border-[#F2EFE9]/12 bg-gradient-to-br from-[#181A20] via-[#13151A] to-[#1F1718] p-6 sm:p-8 text-center space-y-5 shadow-2xl">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#D9A441]/40 bg-[#D9A441]/10 text-[#D9A441] font-mono text-[10px] font-semibold uppercase tracking-[0.14em]">
                <CheckCircle2 size={12} />
                Capítulo concluído
              </span>
              <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#F2EFE9]">
                Cap. {String(currentChapter?.number ?? 1).padStart(2, '0')}
                {currentChapter?.title ? ` — ${currentChapter.title}` : ''}
              </h3>
              <p className="text-xs text-[var(--color-text-muted)]">
                {nextChapter
                  ? `Continue a história com o Capítulo ${nextChapter.number}${nextChapter.title ? ` (${nextChapter.title})` : ''}.`
                  : 'Você chegou ao capítulo mais recente disponível desta obra.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              {nextChapter ? (
                <button
                  type="button"
                  onClick={() => {
                    flushProgress(true);
                    onChangeChapter(nextChapter.id);
                  }}
                  className="btn-yomi-primary px-6 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-[0.09em] inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>Próximo: Cap. {nextChapter.number}</span>
                  <ArrowRight size={14} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    flushProgress(true);
                    onExit();
                  }}
                  className="btn-yomi-primary px-6 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-[0.09em] inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>Voltar à página da obra</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setPageDirection(-1);
                  setCurrentPage(1);
                  scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="px-4 py-2.5 rounded-xl border border-white/15 bg-white/[0.03] hover:border-[#D9A441]/60 text-xs font-medium text-[#F2EFE9] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <RotateCcw size={13} />
                Reler capítulo
              </button>

              <button
                type="button"
                onClick={() =>
                  commentsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
                className="px-4 py-2.5 rounded-xl border border-white/15 bg-white/[0.03] hover:border-[#E53935]/60 text-xs font-medium text-[#F2EFE9] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <MessageSquare size={13} />
                Comentários
              </button>
            </div>
          </div>
        )}

        {/* Chapter Comments */}
        {pages.length > 0 && (
          <div ref={commentsSectionRef} className="w-full mt-10 relative z-20">
            <ChapterCommentsSection
              seriesId={seriesId}
              chapterId={chapterId}
              onRequireAuth={onRequireAuth}
            />
          </div>
        )}
      </div>

      {/* Quick Chapter Menu Drawer */}
      <AnimatePresence>
        {chapterMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={barTransition}
              onClick={() => setChapterMenuOpen(false)}
              className="fixed inset-0 z-[55] bg-black/55 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ opacity: 0, x: -24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={barTransition}
              className="fixed top-14 left-3 bottom-20 z-[60] w-80 max-w-[calc(100vw-24px)] rounded-2xl bg-[#181A20]/96 border border-white/[0.1] shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="px-4 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
                <div className="min-w-0">
                  <span className="font-display text-base font-semibold text-[#F2EFE9] block truncate">
                    Capítulos ({chapters.length})
                  </span>
                  <span className="font-mono text-[10px] text-[var(--color-text-muted)] block truncate">
                    {series?.title}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setChapterMenuOpen(false)}
                  className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-white hover:bg-white/[0.06] cursor-pointer"
                  aria-label="Fechar lista de capítulos"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-2 space-y-1">
                {chapters.map((chap) => {
                  const active = chap.id === chapterId;
                  const read = yomiStorage
                    .getSeriesResumeInfo(seriesId, chapters.length, user?.uid)
                    .completedChapterIds.has(chap.id);
                  return (
                    <button
                      key={chap.id}
                      type="button"
                      onClick={() => {
                        if (!active) {
                          flushProgress(true);
                          onChangeChapter(chap.id);
                        }
                        setChapterMenuOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center gap-3 text-xs cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#E53935]/20 border border-[#E53935]/45 text-white'
                          : 'border border-transparent hover:bg-white/[0.05] text-[#CFCBC2]'
                      }`}
                    >
                      <span className="font-mono text-[11px] font-semibold text-[#D9A441] w-7 shrink-0 tabular-nums">
                        {String(chap.number).padStart(2, '0')}
                      </span>
                      <span className="flex-1 truncate font-medium">
                        {chap.title || `Capítulo ${chap.number}`}
                      </span>
                      {read && (
                        <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Private Note Drawer/Modal */}
      <AnimatePresence>
        {noteOpen && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={barTransition}
            className="fixed bottom-20 right-4 z-[60] w-80 max-w-[calc(100vw-32px)] rounded-2xl bg-[var(--color-surface)] border border-[#D9A441]/45 p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="font-display text-xs font-bold text-[#D9A441] flex items-center gap-1.5">
                <StickyNote size={14} />
                Nota Privada · Página {currentPage}
              </span>
              <button
                type="button"
                onClick={() => setNoteOpen(false)}
                className="text-[var(--color-text-muted)] hover:text-white cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>
            <textarea
              rows={4}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              maxLength={1200}
              placeholder="Escreva uma anotação privada visível somente para você..."
              className="w-full text-xs p-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[#D9A441] resize-none"
            />
            <div className="flex items-center justify-between gap-2">
              {hasCurrentNote ? (
                <button
                  type="button"
                  onClick={() => {
                    yomiStorage.deletePageNote(chapterId, currentPage, user?.uid);
                    setNoteDraft('');
                    setHasCurrentNote(false);
                    toast.info('Nota excluída.');
                  }}
                  className="text-xs text-rose-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 size={12} /> Excluir
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={handleSaveNote}
                className="px-4 py-1.5 rounded-lg bg-[#D9A441] hover:bg-[#f0c783] text-[#101114] text-xs font-bold cursor-pointer transition-colors"
              >
                Salvar Nota
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Auto-hiding Footer Progress Bar */}
      <motion.footer
        initial={false}
        animate={{ y: barsVisible ? 0 : '105%', opacity: barsVisible ? 1 : 0 }}
        transition={barTransition}
        onMouseEnter={() => clearHideTimer()}
        onMouseLeave={() => scheduleHideBars()}
        className="fixed bottom-0 left-0 right-0 z-50 px-4 py-3 bg-[#101114]/92 backdrop-blur-xl border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3 text-xs"
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!prevChapter}
            onClick={() => {
              if (prevChapter) {
                flushProgress(true);
                onChangeChapter(prevChapter.id);
              }
            }}
            className="px-2.5 py-1.5 rounded-lg border border-[var(--color-border)] hover:border-white/25 disabled:opacity-35 cursor-pointer transition-colors"
          >
            Cap. Anterior
          </button>
          <button
            type="button"
            disabled={!nextChapter}
            onClick={() => {
              if (nextChapter) {
                flushProgress(true);
                onChangeChapter(nextChapter.id);
              }
            }}
            className="px-2.5 py-1.5 rounded-lg border border-[var(--color-border)] hover:border-white/25 disabled:opacity-35 cursor-pointer transition-colors"
          >
            Próximo Cap.
          </button>
        </div>

        <div className="flex-1 max-w-md flex items-center gap-3 min-w-[200px]">
          <button
            type="button"
            disabled={(mode === 'RTL' ? currentPage >= totalPages : currentPage <= 1) || mode === 'WEBTOON'}
            onClick={mode === 'RTL' ? goNext : goPrev}
            className="p-1.5 rounded-lg border border-[var(--color-border)] hover:border-white/25 disabled:opacity-35 cursor-pointer transition-colors"
            aria-label={mode === 'RTL' ? 'Próxima página' : 'Página anterior'}
          >
            <ChevronLeft size={15} />
          </button>

          <div className="flex-1 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-mono text-[var(--color-text-muted)] tabular-nums">
              <span>
                Pág. {totalPages > 0 ? currentPage : 0}/{totalPages}
              </span>
              <span>
                {pagesRemaining === 0
                  ? 'Fim do capítulo'
                  : `Faltam ${pagesRemaining} pág. (~${estimatedMinutesLeft} min)`}
              </span>
            </div>
            {mode !== 'WEBTOON' && totalPages > 1 ? (
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={1}
                  max={totalPages}
                  value={currentPage}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setPageDirection(next >= currentPage ? 1 : -1);
                    setCurrentPage(next);
                    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
                  }}
                  aria-label="Selecionar página"
                  className="w-full h-1.5 rounded-full appearance-none cursor-pointer bg-white/15 accent-[#E53935]"
                />
              </div>
            ) : (
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full w-full origin-left bg-gradient-to-r from-[#E53935] to-[#D9A441] transition-transform duration-300 motion-reduce:transition-none"
                  style={{ transform: `scaleX(${progressRatio})` }}
                />
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={(mode === 'RTL' ? currentPage <= 1 : currentPage >= totalPages) || mode === 'WEBTOON'}
            onClick={mode === 'RTL' ? goPrev : goNext}
            className="p-1.5 rounded-lg border border-[var(--color-border)] hover:border-white/25 disabled:opacity-35 cursor-pointer transition-colors"
            aria-label={mode === 'RTL' ? 'Página anterior' : 'Próxima página'}
          >
            <ChevronRight size={15} />
          </button>
        </div>

        <div className="hidden sm:flex items-center gap-1.5 font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums">
          <Timer size={13} className="text-[var(--color-primary)]" />
          <span>
            {Math.floor(readingSeconds / 60)}m {String(readingSeconds % 60).padStart(2, '0')}s
          </span>
        </div>
      </motion.footer>
    </div>
  );
};
