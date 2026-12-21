import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  List,
  Loader2,
  Lock,
  MessageSquare,
  RotateCcw,
  StickyNote,
  Timer,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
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
  onPageChange?: (page: number) => void;
  onRequireAuth?: () => void;
}

const PRELOAD_AHEAD = 3;
const AUTO_HIDE_MS = 3600;
const PROGRESS_DEBOUNCE_MS = 500;

interface WebtoonPageSlotProps {
  page: ChapterPage;
  rootRef: React.RefObject<HTMLDivElement | null>;
  eager: boolean;
  defaultRatio: string;
}

/**
 * Progressive viewport-aware slot for WEBTOON mode.
 * Mounts only images within ~900px of the viewport while keeping exact vertical geometry
 * via aspect-ratio placeholders to avoid layout jumps and high memory spikes.
 */
const WebtoonPageSlot: React.FC<WebtoonPageSlotProps> = ({
  page,
  rootRef,
  eager,
  defaultRatio,
}) => {
  const slotRef = useRef<HTMLDivElement>(null);
  const isDataUrl = page.image_url.startsWith('data:');
  const [shouldRender, setShouldRender] = useState(eager || isDataUrl);
  const [loaded, setLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    setLoaded(false);
    setHasError(false);
  }, [page.image_url]);

  useEffect(() => {
    if (eager || isDataUrl) {
      setShouldRender(true);
      return;
    }
    const el = slotRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShouldRender(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldRender(true);
          observer.disconnect();
        }
      },
      {
        root: rootRef.current,
        rootMargin: '900px 0px',
      },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [eager, isDataUrl, rootRef]);

  const aspectRatio =
    page.width && page.height && page.height > 0
      ? `${page.width} / ${page.height}`
      : defaultRatio;

  return (
    <div
      ref={slotRef}
      data-page-number={page.page_number}
      className="relative w-full overflow-hidden bg-[#121418]"
      style={loaded && !hasError ? undefined : { aspectRatio }}
    >
      {hasError ? (
        <div className="w-full h-full min-h-[240px] flex flex-col items-center justify-center gap-2 text-xs text-white/70 p-4 text-center">
          <AlertCircle size={20} className="text-rose-400" />
          <span>Falha ao carregar a página {page.page_number}.</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setHasError(false);
              setLoaded(false);
              setRetryCount((n) => n + 1);
            }}
            className="px-3 py-1 rounded-md border border-white/25 hover:border-[var(--color-primary)] text-[11px] font-mono cursor-pointer"
          >
            Tentar novamente
          </button>
        </div>
      ) : shouldRender ? (
        <img
          key={retryCount}
          src={page.image_url}
          alt={`Página ${page.page_number}`}
          width={page.width}
          height={page.height}
          loading={eager || isDataUrl ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setHasError(true)}
          className={`w-full h-auto block select-none transition-opacity duration-200 ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-[10px] font-mono text-white/25">
          {page.page_number}
        </div>
      )}
    </div>
  );
};

export const ReaderEngine: React.FC<ReaderEngineProps> = ({
  seriesId,
  chapterId,
  initialPage = 1,
  onExit,
  onChangeChapter,
  onPageChange,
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
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [failedPagedUrls, setFailedPagedUrls] = useState<Set<string>>(() => new Set());

  const [currentPage, setCurrentPage] = useState(Math.max(1, initialPage));
  const [pageDirection, setPageDirection] = useState<1 | -1>(1);
  const userChoseModeRef = useRef(false);
  const [mode, setMode] = useState<ReadingMode>(() => {
    const initialSeries = yomiStorage.getSeriesById(seriesId);
    return getDefaultReadingModeForFormat(resolveSeriesFormat(initialSeries));
  });
  const [isNarrowScreen, setIsNarrowScreen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );
  const effectiveMode: ReadingMode =
    mode === 'DOUBLE_PAGE' && isNarrowScreen ? 'LTR' : mode;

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

  // Auto-hide immersive reader chrome & drawers
  const [barsVisible, setBarsVisible] = useState(true);
  const [chapterMenuOpen, setChapterMenuOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'CHAPTERS' | 'INFO'>('CHAPTERS');
  const [commentsDrawerOpen, setCommentsDrawerOpen] = useState(false);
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
  const readingSecondsRef = useRef(0);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const restoredScrollForChapterRef = useRef<string | null>(null);
  const pendingScrollRatioRef = useRef<number | null>(null);
  const progressTimerRef = useRef<number | null>(null);
  const urlSyncTimerRef = useRef<number | null>(null);

  // Live state snapshot ref for reliable flush on unmount/pagehide
  const latestProgressRef = useRef({
    seriesId,
    chapterId,
    currentPage: Math.max(1, initialPage),
    totalPages: 0,
    scrollPosition: 0,
    mode: effectiveMode,
    isVisitor,
  });

  useEffect(() => {
    latestProgressRef.current = {
      seriesId,
      chapterId,
      currentPage,
      totalPages: pages.length,
      scrollPosition,
      mode: effectiveMode,
      isVisitor,
    };
  }, [seriesId, chapterId, currentPage, pages.length, scrollPosition, effectiveMode, isVisitor]);

  useEffect(() => {
    readingSecondsRef.current = readingSeconds;
  }, [readingSeconds]);

  // Responsive viewport listener for double-page fallback on narrow screens
  useEffect(() => {
    const onResize = () => setIsNarrowScreen(window.innerWidth < 768);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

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

  const anyPanelOpen = noteOpen || chapterMenuOpen || commentsDrawerOpen;

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleHideBars = useCallback(() => {
    clearHideTimer();
    if (anyPanelOpen || loadingPages || pages.length === 0) return;
    hideTimerRef.current = window.setTimeout(() => {
      setBarsVisible(false);
    }, AUTO_HIDE_MS);
  }, [clearHideTimer, anyPanelOpen, loadingPages, pages.length]);

  const revealBars = useCallback(
    (autoHide = true) => {
      setBarsVisible(true);
      if (autoHide) scheduleHideBars();
      else clearHideTimer();
    },
    [scheduleHideBars, clearHideTimer],
  );

  // Keep bars visible whenever any drawer/panel opens or chapter is loading/empty
  useEffect(() => {
    if (anyPanelOpen || loadingPages || pages.length === 0 || Boolean(loadError)) {
      setBarsVisible(true);
      clearHideTimer();
      return;
    }
    scheduleHideBars();
    return () => clearHideTimer();
  }, [anyPanelOpen, loadingPages, pages.length, loadError, scheduleHideBars, clearHideTimer]);

  // Reset manual mode flag only when switching to a different series
  useEffect(() => {
    userChoseModeRef.current = false;
    const found = yomiStorage.getSeriesById(seriesId);
    setMode(getDefaultReadingModeForFormat(resolveSeriesFormat(found)));
  }, [seriesId]);

  // Flush reading progress immediately using latest snapshot ref
  const flushProgressSnapshot = useCallback((immediateFirestore: boolean) => {
    if (progressTimerRef.current !== null) {
      window.clearTimeout(progressTimerRef.current);
      progressTimerRef.current = null;
    }
    const snap = latestProgressRef.current;
    if (snap.isVisitor || snap.totalPages === 0) return;
    yomiStorage.saveReadingProgress({
      series_id: snap.seriesId,
      chapter_id: snap.chapterId,
      page: snap.currentPage,
      totalPages: snap.totalPages,
      scroll_position: snap.scrollPosition,
      reading_mode: snap.mode,
      immediateFirestore,
    });
  }, []);

  // Load chapter list & pages strictly online (no offline chapter downloads or caches)
  useEffect(() => {
    let active = true;
    restoredScrollForChapterRef.current = null;

    const existingProgress = yomiStorage
      .getReadingProgress(seriesId, user?.uid)
      .find((p) => p.chapter_id === chapterId);

    const startPage = Math.max(1, initialPage);
    if (
      existingProgress &&
      typeof existingProgress.scroll_position === 'number' &&
      existingProgress.scroll_position > 0 &&
      existingProgress.scroll_position < 1 &&
      (startPage === 1 || Math.abs(startPage - (existingProgress.page || 1)) <= 1)
    ) {
      pendingScrollRatioRef.current = existingProgress.scroll_position;
    } else if (startPage > 1) {
      pendingScrollRatioRef.current = null;
    } else {
      pendingScrollRatioRef.current = 0;
    }

    setLoadingPages(true);
    setLoadError(null);
    setLockedForSubscription(false);
    setNeedsSignIn(false);
    setFailedPagedUrls(new Set());
    setPages([]);
    setCurrentPage(startPage);
    setScrollPosition(pendingScrollRatioRef.current ?? 0);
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
            if (demoPages.length > 0 && startPage > demoPages.length) {
              setCurrentPage(demoPages.length);
            }
          }
          return;
        }

        if (isVisitor || !user) {
          if (active) {
            setNeedsSignIn(true);
            setLoadingPages(false);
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
          if (active) {
            setLoadError(
              'Você está offline. Conecte-se à internet para continuar a leitura deste capítulo.',
            );
          }
          return;
        }

        const remotePages = await yomiFirestore.getChapterPages(chapterId);
        if (active) {
          setPages(remotePages);
          if (remotePages.length > 0 && startPage > remotePages.length) {
            setCurrentPage(remotePages.length);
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
        if (active) {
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
    };
  }, [seriesId, chapterId, initialPage, canManageCatalog, user, isVisitor]);

  // Restore exact scroll_position in WEBTOON mode once pages layout
  useEffect(() => {
    if (
      loadingPages ||
      pages.length === 0 ||
      effectiveMode !== 'WEBTOON' ||
      restoredScrollForChapterRef.current === chapterId
    ) {
      return;
    }

    const container = scrollContainerRef.current;
    if (!container) return;

    restoredScrollForChapterRef.current = chapterId;
    const savedRatio = pendingScrollRatioRef.current;

    const applyScroll = () => {
      if (!scrollContainerRef.current) return;
      const el = scrollContainerRef.current;
      const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
      if (maxScroll <= 0) return;

      if (savedRatio !== null && savedRatio > 0) {
        el.scrollTo({ top: savedRatio * maxScroll, behavior: 'auto' });
        setScrollPosition(savedRatio);
      } else if (initialPage > 1 && pages.length > 1) {
        const target = el.querySelector<HTMLElement>(`[data-page-number="${initialPage}"]`);
        if (target) {
          el.scrollTo({ top: Math.max(0, target.offsetTop - 64), behavior: 'auto' });
        } else {
          const ratio = (initialPage - 1) / (pages.length - 1);
          el.scrollTo({ top: ratio * maxScroll, behavior: 'auto' });
          setScrollPosition(ratio);
        }
      } else {
        el.scrollTo({ top: 0, behavior: 'auto' });
      }
    };

    requestAnimationFrame(() => requestAnimationFrame(applyScroll));
  }, [loadingPages, pages.length, effectiveMode, chapterId, initialPage]);

  // Smart preload for paged modes: next 3 pages + previous page
  useEffect(() => {
    if (pages.length === 0 || effectiveMode === 'WEBTOON') return;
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
  }, [currentPage, pages, effectiveMode]);

  // Sync bookmark & private note state for current page
  useEffect(() => {
    const uid = user?.uid;
    const existingNote = yomiStorage.getPageNoteForPage(chapterId, currentPage, uid);
    setNoteDraft(existingNote?.text || '');
    setHasCurrentNote(Boolean(existingNote));

    const bms = yomiStorage.getBookmarks(chapterId);
    setIsBookmarked(bms.some((b) => b.page_number === currentPage));
  }, [chapterId, currentPage, user?.uid]);

  // Debounced URL sync for current page (supports F5 refresh on exact page)
  useEffect(() => {
    if (!onPageChange || loadingPages || pages.length === 0) return;
    if (urlSyncTimerRef.current !== null) window.clearTimeout(urlSyncTimerRef.current);
    urlSyncTimerRef.current = window.setTimeout(() => {
      onPageChange(currentPage);
    }, 350);
    return () => {
      if (urlSyncTimerRef.current !== null) window.clearTimeout(urlSyncTimerRef.current);
    };
  }, [currentPage, loadingPages, pages.length, onPageChange]);

  // Internal reading time tracker & milestone banner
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
    return () => clearInterval(timer);
  }, [isVisitor, loadingPages, pages.length, user?.uid]);

  // Debounced reading progress persistence (immediate on chapter completion)
  useEffect(() => {
    if (isVisitor || pages.length === 0) return;
    const reachedEnd = currentPage >= pages.length;
    if (reachedEnd) {
      flushProgressSnapshot(true);
      return;
    }
    if (progressTimerRef.current !== null) {
      window.clearTimeout(progressTimerRef.current);
    }
    progressTimerRef.current = window.setTimeout(() => {
      flushProgressSnapshot(false);
    }, PROGRESS_DEBOUNCE_MS);
    return () => {
      if (progressTimerRef.current !== null) {
        window.clearTimeout(progressTimerRef.current);
      }
    };
  }, [currentPage, scrollPosition, effectiveMode, pages.length, isVisitor, flushProgressSnapshot]);

  // Flush progress & remaining reading seconds on chapter change, pagehide, or unmount
  useEffect(() => {
    const activeChapterId = chapterId;
    const onPageHide = () => flushProgressSnapshot(true);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      if (progressTimerRef.current !== null) {
        window.clearTimeout(progressTimerRef.current);
        progressTimerRef.current = null;
      }
      const leftover = readingSecondsRef.current - loggedSecondsRef.current;
      if (leftover > 0 && !latestProgressRef.current.isVisitor) {
        yomiStorage.logReadingTime(leftover, user?.uid);
        loggedSecondsRef.current = readingSecondsRef.current;
      }
      if (latestProgressRef.current.chapterId === activeChapterId) {
        flushProgressSnapshot(true);
      }
    };
  }, [chapterId, flushProgressSnapshot, user?.uid]);

  const totalPages = pages.length;

  // Compute double-page spreads cleanly (isolating cover page 1 alone)
  const normalizeDoublePageStart = useCallback(
    (pageNum: number): number => {
      const clamped = Math.max(1, Math.min(totalPages || 1, pageNum));
      if (clamped === 1) return 1;
      return clamped % 2 === 0 ? clamped : clamped - 1;
    },
    [totalPages],
  );

  const goNext = useCallback(() => {
    if (totalPages === 0) return;
    setPageDirection(1);
    setCurrentPage((p) => {
      let next = p + 1;
      if (effectiveMode === 'DOUBLE_PAGE') {
        const start = normalizeDoublePageStart(p);
        next = start === 1 ? 2 : start + 2;
      }
      const clamped = Math.min(totalPages, next);
      if (clamped !== p && scrollContainerRef.current && effectiveMode !== 'WEBTOON') {
        scrollContainerRef.current.scrollTo({ top: 0, behavior: 'auto' });
      }
      return clamped;
    });
  }, [totalPages, effectiveMode, normalizeDoublePageStart]);

  const goPrev = useCallback(() => {
    if (totalPages === 0) return;
    setPageDirection(-1);
    setCurrentPage((p) => {
      let prev = p - 1;
      if (effectiveMode === 'DOUBLE_PAGE') {
        const start = normalizeDoublePageStart(p);
        prev = start <= 2 ? 1 : start - 2;
      }
      const clamped = Math.max(1, prev);
      if (clamped !== p && scrollContainerRef.current && effectiveMode !== 'WEBTOON') {
        scrollContainerRef.current.scrollTo({ top: 0, behavior: 'auto' });
      }
      return clamped;
    });
  }, [totalPages, effectiveMode, normalizeDoublePageStart]);

  // Keyboard navigation (respecting modifier keys & RTL manga arrow direction)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') {
        if (commentsDrawerOpen) {
          setCommentsDrawerOpen(false);
          return;
        }
        if (chapterMenuOpen) {
          setChapterMenuOpen(false);
          return;
        }
        if (noteOpen) {
          setNoteOpen(false);
          return;
        }
        flushProgressSnapshot(true);
        onExit();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (effectiveMode === 'RTL') goPrev();
        else goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (effectiveMode === 'RTL') goNext();
        else goPrev();
      } else if (e.key.toLowerCase() === 'n') {
        setNoteOpen((v) => !v);
      } else if (e.key.toLowerCase() === 'c') {
        setCommentsDrawerOpen((v) => !v);
      } else if (e.key.toLowerCase() === 'h') {
        setBarsVisible((v) => {
          const next = !v;
          if (next) scheduleHideBars();
          else clearHideTimer();
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    effectiveMode,
    commentsDrawerOpen,
    chapterMenuOpen,
    noteOpen,
    goNext,
    goPrev,
    onExit,
    flushProgressSnapshot,
    scheduleHideBars,
    clearHideTimer,
  ]);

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
    toast.success(added ? `Página ${currentPage} marcada.` : 'Marcador removido.');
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
    if (effectiveMode === 'RTL') {
      if (zone === 'LEFT') goNext();
      else goPrev();
    } else {
      if (zone === 'LEFT') goPrev();
      else goNext();
    }
  };

  const handleMouseMoveEdge = (e: React.MouseEvent<HTMLDivElement>) => {
    if (anyPanelOpen) return;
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
    if (effectiveMode === 'WEBTOON') return pages;
    if (effectiveMode === 'DOUBLE_PAGE') {
      const start = normalizeDoublePageStart(currentPage);
      if (start === 1) {
        return [pages[0]];
      }
      const first = pages[start - 1];
      const second = pages[start];
      return second ? [first, second] : first ? [first] : [];
    }
    const single = pages[currentPage - 1];
    return single ? [single] : [];
  }, [pages, effectiveMode, currentPage, normalizeDoublePageStart]);

  const defaultWebtoonRatio = seriesFormat === 'MANHWA' ? '860 / 1480' : '860 / 1220';
  const pageSlideOffset = prefersReduced ? 0 : pageDirection * (effectiveMode === 'RTL' ? -18 : 18);
  const barTransition = prefersReduced
    ? { duration: 0 }
    : { duration: 0.22, ease: [0.22, 1, 0.36, 1] as const };

  return (
    <div
      className={`fixed inset-0 z-40 overflow-hidden transition-colors duration-200 ${surfaceClass}`}
      onMouseMove={handleMouseMoveEdge}
    >
      {/* Subtle reading progress hairline at top viewport edge */}
      <div className="fixed top-0 left-0 right-0 z-[60] h-[2px] bg-white/[0.06] pointer-events-none">
        <div
          className="h-full w-full origin-left bg-[var(--color-primary)] transition-transform duration-300 motion-reduce:transition-none"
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
        className="fixed top-0 left-0 right-0 z-50 px-3 sm:px-4 py-2.5 bg-[#101114]/94 text-[#F2EFE9] backdrop-blur-xl border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2 sm:gap-3"
      >
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              flushProgressSnapshot(true);
              onExit();
            }}
            className="p-2 rounded-lg border border-white/10 bg-white/[0.03] hover:border-[var(--color-primary)]/60 text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            title="Voltar para a obra (Esc)"
          >
            <ArrowLeft size={15} />
            <span className="hidden sm:inline">Sair</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setDrawerTab('CHAPTERS');
              setChapterMenuOpen((v) => !v);
            }}
            className={`min-w-0 text-left px-2.5 py-1.5 -ml-1 rounded-lg border transition-colors cursor-pointer ${
              chapterMenuOpen
                ? 'border-[var(--color-primary)]/60 bg-[var(--color-primary)]/12'
                : 'border-transparent hover:border-white/10 hover:bg-white/[0.04]'
            }`}
            title="Capítulos e informações da obra"
          >
            <h2 className="font-display text-base font-semibold truncate leading-tight flex items-center gap-1.5">
              <span className="truncate">{series?.title || 'Leitor NANQUIM'}</span>
              <List size={14} className="shrink-0 text-[#D9A441]" />
            </h2>
            <p className="font-mono text-[10.5px] text-white/60 truncate tabular-nums flex items-center gap-1.5">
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

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <ReaderModeSelector
            mode={mode}
            onChange={(m) => {
              userChoseModeRef.current = true;
              setMode(m);
              yomiStorage.setDefaultReadingMode(m);
              if (m === 'DOUBLE_PAGE' && isNarrowScreen) {
                toast.info('Em telas estreitas, o modo página dupla exibe uma página por vez.');
              }
            }}
          />

          <div className="hidden md:inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#22252E] border border-white/10 text-xs">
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
            className="hidden sm:inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-[#22252E] border border-white/10"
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
            className={`p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
              isBookmarked
                ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/20 text-[var(--color-primary)]'
                : 'border-white/10 hover:border-[var(--color-primary)]'
            }`}
            title="Marcar página"
          >
            <Bookmark size={15} className={isBookmarked ? 'fill-current' : ''} />
          </button>

          <button
            type="button"
            onClick={() => setNoteOpen((v) => !v)}
            className={`px-2.5 py-2 rounded-lg border text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              hasCurrentNote || noteOpen
                ? 'border-[#D9A441] bg-[#D9A441]/15 text-[#D9A441]'
                : 'border-white/10 hover:border-[#D9A441]'
            }`}
            title="Anotação privada nesta página (N)"
          >
            <StickyNote size={14} />
            <span className="hidden lg:inline">Nota</span>
          </button>

          <button
            type="button"
            onClick={() => setCommentsDrawerOpen((v) => !v)}
            className={`px-2.5 py-2 rounded-lg border text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              commentsDrawerOpen
                ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/20 text-[#F2EFE9]'
                : 'border-white/10 hover:border-[var(--color-primary)]'
            }`}
            title="Abrir discussão do capítulo (C)"
          >
            <MessageSquare size={14} />
            <span className="hidden lg:inline">Comentários</span>
          </button>
        </div>
      </motion.header>

      {/* Time Spent Reading Milestone Banner */}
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
              className="text-white/60 hover:text-white cursor-pointer"
              aria-label="Fechar aviso"
            >
              <X size={13} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Immersive Viewport — never unmounted when Comments Drawer opens */}
      <div
        ref={scrollContainerRef}
        onScroll={(e) => {
          if (effectiveMode !== 'WEBTOON' || pages.length === 0) return;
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
          <div className="my-auto flex flex-col items-center gap-3 text-xs text-white/60">
            <Loader2 size={26} className="animate-spin text-[var(--color-primary)]" />
            <span>Carregando páginas do capítulo...</span>
          </div>
        ) : needsSignIn ? (
          <div className="my-auto max-w-md text-center space-y-4 p-7 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border-strong)] shadow-xl">
            <div className="w-12 h-12 mx-auto rounded-full bg-[var(--color-primary-soft)] border border-[var(--color-primary)]/35 flex items-center justify-center text-[var(--color-primary)]">
              <Lock size={20} />
            </div>
            <div className="space-y-1.5">
              <p className="font-display text-xl font-semibold text-[var(--color-text)]">
                Entre para ler este capítulo
              </p>
              <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
                Capítulos do catálogo exigem sessão verificada com conta Google para validação de acesso.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {onRequireAuth && (
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="btn-yomi-primary px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Entrar
                </button>
              )}
              <button
                type="button"
                onClick={onExit}
                className="px-4 py-2 rounded-lg border border-[var(--color-border-strong)] text-xs font-medium text-[var(--color-text)] hover:border-[var(--color-primary)] cursor-pointer"
              >
                Voltar para a obra
              </button>
            </div>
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
              className="px-4 py-2 rounded-lg border border-[var(--color-border-strong)] text-xs font-medium text-[var(--color-text)] hover:border-[var(--color-primary)] cursor-pointer"
            >
              Voltar para a obra
            </button>
          </div>
        ) : loadError ? (
          <div className="my-auto max-w-md text-center space-y-3 p-6 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)]">
            <AlertCircle size={26} className="mx-auto text-rose-400" />
            <p className="text-xs text-[var(--color-text)]">{loadError}</p>
            <button
              type="button"
              onClick={onExit}
              className="px-4 py-2 rounded-lg border border-[var(--color-border-strong)] text-xs font-medium text-[var(--color-text)] hover:border-[var(--color-primary)] cursor-pointer"
            >
              Voltar para a obra
            </button>
          </div>
        ) : pages.length === 0 ? (
          <div className="my-auto max-w-md text-center space-y-3 p-6 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)]">
            <p className="font-display text-base font-bold">Capítulo sem páginas carregadas</p>
            <p className="text-xs text-[var(--color-text-muted)]">
              As páginas deste capítulo ainda não foram enviadas ao Firebase Storage pelo painel editorial.
            </p>
          </div>
        ) : effectiveMode === 'WEBTOON' ? (
          <div
            onClick={() => {
              if (barsVisible) {
                clearHideTimer();
                setBarsVisible(false);
              } else {
                revealBars(true);
              }
            }}
            className="w-full flex flex-col items-center gap-0.5 cursor-pointer"
            style={{ maxWidth: `${Math.round((zoom / 100) * 920)}px` }}
          >
            {visiblePages.map((pg) => (
              <WebtoonPageSlot
                key={`${chapterId}-${pg.page_number}`}
                page={pg}
                rootRef={scrollContainerRef}
                eager={pg.page_number <= 3 || Math.abs(pg.page_number - initialPage) <= 2}
                defaultRatio={defaultWebtoonRatio}
              />
            ))}
          </div>
        ) : (
          <div
            className="relative w-full flex justify-center items-start min-h-[70vh]"
            style={{ maxWidth: `${Math.round((zoom / 100) * (effectiveMode === 'DOUBLE_PAGE' ? 1160 : 920))}px` }}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${chapterId}-${visiblePages.map((p) => p.page_number).join('-')}-${effectiveMode}`}
                initial={{ opacity: 0, x: pageSlideOffset }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -pageSlideOffset }}
                transition={
                  prefersReduced ? { duration: 0 } : { duration: 0.16, ease: [0.22, 1, 0.36, 1] }
                }
                className={`w-full flex ${
                  effectiveMode === 'DOUBLE_PAGE' && visiblePages.length === 2
                    ? 'flex-row justify-center items-start gap-2'
                    : 'flex-col items-center'
                }`}
              >
                {visiblePages.map((pg) =>
                  failedPagedUrls.has(pg.image_url) ? (
                    <div
                      key={`${chapterId}-${pg.page_number}-err`}
                      className={`rounded-sm bg-[#121418] border border-white/10 min-h-[420px] flex flex-col items-center justify-center gap-3 p-6 text-xs text-white/75 relative z-20 ${
                        effectiveMode === 'DOUBLE_PAGE' && visiblePages.length === 2
                          ? 'w-[49%]'
                          : 'w-full'
                      }`}
                    >
                      <AlertCircle size={22} className="text-rose-400" />
                      <span>Falha ao carregar a página {pg.page_number}.</span>
                      <button
                        type="button"
                        onClick={() =>
                          setFailedPagedUrls((prev) => {
                            const next = new Set(prev);
                            next.delete(pg.image_url);
                            return next;
                          })
                        }
                        className="px-3 py-1.5 rounded-md border border-white/25 hover:border-[var(--color-primary)] font-mono text-[11px] cursor-pointer"
                      >
                        Tentar novamente
                      </button>
                    </div>
                  ) : (
                    <img
                      key={`${chapterId}-${pg.page_number}`}
                      src={pg.image_url}
                      alt={`Página ${pg.page_number}`}
                      width={pg.width}
                      height={pg.height}
                      onError={() =>
                        setFailedPagedUrls((prev) => {
                          const next = new Set(prev);
                          next.add(pg.image_url);
                          return next;
                        })
                      }
                      className={`rounded-sm shadow-2xl select-none bg-[#101114] ${
                        effectiveMode === 'DOUBLE_PAGE' && visiblePages.length === 2
                          ? 'max-w-[49%] h-auto'
                          : 'w-full h-auto'
                      }`}
                    />
                  ),
                )}
              </motion.div>
            </AnimatePresence>

            {/* Ergonomic side tap zones (RTL / LTR aware) + center bar toggle */}
            <div className="absolute inset-0 flex z-10 pointer-events-auto">
              <button
                type="button"
                onClick={() => handleZoneTap('LEFT')}
                aria-label={effectiveMode === 'RTL' ? 'Próxima página' : 'Página anterior'}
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
                aria-label={effectiveMode === 'RTL' ? 'Página anterior' : 'Próxima página'}
                className="group w-[28%] h-full cursor-pointer flex items-center justify-end pr-3 focus:outline-none"
              >
                <span className="hidden md:flex w-9 h-9 rounded-full bg-black/55 border border-white/15 items-center justify-center text-white/80 opacity-0 group-hover:opacity-100 transition-opacity">
                  <ChevronRight size={18} />
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Calm Editorial End-of-Chapter Panel */}
        {pages.length > 0 && (effectiveMode === 'WEBTOON' || currentPage >= totalPages) && (
          <div className="w-full max-w-2xl mt-12 relative z-20 border-t border-white/15 pt-8 pb-4 text-center space-y-5">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#D9A441]">
                <CheckCircle2 size={13} />
                Capítulo concluído
              </span>
              <h3 className="font-display text-2xl sm:text-3xl font-semibold text-current">
                Cap. {String(currentChapter?.number ?? 1).padStart(2, '0')}
                {currentChapter?.title ? ` — ${currentChapter.title}` : ''}
              </h3>
              <p className="text-xs opacity-70">
                {nextChapter
                  ? `Próximo disponível: Capítulo ${nextChapter.number}${nextChapter.title ? ` (${nextChapter.title})` : ''}.`
                  : 'Você chegou ao capítulo mais recente desta obra.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              {nextChapter ? (
                <button
                  type="button"
                  onClick={() => {
                    flushProgressSnapshot(true);
                    onChangeChapter(nextChapter.id);
                  }}
                  className="btn-yomi-primary px-6 py-2.5 rounded-lg text-xs font-semibold uppercase tracking-[0.08em] inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>Próximo: Cap. {nextChapter.number}</span>
                  <ArrowRight size={14} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    flushProgressSnapshot(true);
                    onExit();
                  }}
                  className="btn-yomi-primary px-6 py-2.5 rounded-lg text-xs font-semibold uppercase tracking-[0.08em] inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>Voltar à página da obra</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setPageDirection(-1);
                  setCurrentPage(1);
                  setScrollPosition(0);
                  scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="px-4 py-2.5 rounded-lg border border-current/20 hover:border-[#D9A441]/60 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <RotateCcw size={13} />
                Reler capítulo
              </button>

              <button
                type="button"
                onClick={() => setCommentsDrawerOpen(true)}
                className="px-4 py-2.5 rounded-lg border border-current/20 hover:border-[var(--color-primary)]/60 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <MessageSquare size={13} />
                Abrir comentários
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Combined Chapters & Work Info Drawer (Left) */}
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
              className="fixed top-14 left-3 bottom-20 z-[60] w-80 max-w-[calc(100vw-24px)] rounded-xl bg-[#14161B]/98 border border-white/[0.1] shadow-2xl flex flex-col overflow-hidden text-[#F2EFE9]"
            >
              <div className="px-4 pt-3.5 pb-2 border-b border-white/[0.08] flex items-center justify-between">
                <div className="flex items-center gap-4 text-xs font-mono">
                  <button
                    type="button"
                    onClick={() => setDrawerTab('CHAPTERS')}
                    className={`pb-2 border-b cursor-pointer transition-colors ${
                      drawerTab === 'CHAPTERS'
                        ? 'text-white border-[var(--color-primary)] font-semibold'
                        : 'text-white/55 border-transparent hover:text-white'
                    }`}
                  >
                    Capítulos ({chapters.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrawerTab('INFO')}
                    className={`pb-2 border-b cursor-pointer transition-colors ${
                      drawerTab === 'INFO'
                        ? 'text-white border-[var(--color-primary)] font-semibold'
                        : 'text-white/55 border-transparent hover:text-white'
                    }`}
                  >
                    Sobre a obra
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setChapterMenuOpen(false)}
                  className="p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/[0.06] cursor-pointer mb-1"
                  aria-label="Fechar painel"
                >
                  <X size={16} />
                </button>
              </div>

              {drawerTab === 'CHAPTERS' ? (
                <div className="flex-1 overflow-y-auto p-2 space-y-1">
                  {chapters.map((chap) => {
                    const active = chap.id === chapterId;
                    const prog = yomiStorage
                      .getReadingProgress(seriesId, user?.uid)
                      .find((p) => p.chapter_id === chap.id);
                    const read = Boolean(prog && (prog.completed || prog.percentage >= 95));
                    const inProg = Boolean(prog && !read && (prog.page > 1 || prog.percentage > 0));
                    return (
                      <button
                        key={chap.id}
                        type="button"
                        onClick={() => {
                          if (!active) {
                            flushProgressSnapshot(true);
                            onChangeChapter(chap.id);
                          }
                          setChapterMenuOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2.5 rounded-lg flex items-center gap-3 text-xs cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#E53935]/18 border border-[#E53935]/40 text-white'
                            : 'border border-transparent hover:bg-white/[0.05] text-[#CFCBC2]'
                        }`}
                      >
                        <span className="font-mono text-[11px] font-semibold text-[#D9A441] w-7 shrink-0 tabular-nums">
                          {String(chap.number).padStart(2, '0')}
                        </span>
                        <span className="flex-1 truncate font-medium">
                          {chap.title || `Capítulo ${chap.number}`}
                        </span>
                        {read ? (
                          <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
                        ) : inProg ? (
                          <span className="font-mono text-[9.5px] text-[#D9A441] shrink-0">
                            {prog?.percentage}%
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
                  <div className="space-y-1">
                    <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#D9A441] flex items-center gap-1.5">
                      <BookOpen size={12} />
                      {formatMeta.label}
                    </div>
                    <h4 className="font-display text-xl font-semibold text-white">
                      {series?.title}
                    </h4>
                    <p className="text-white/60 font-mono text-[11px]">
                      {series?.author}
                      {series?.artist && series.artist !== series.author
                        ? ` · Arte: ${series.artist}`
                        : ''}
                    </p>
                  </div>
                  <p className="text-white/75 leading-relaxed text-[13px]">
                    {series?.synopsis || 'Sem sinopse cadastrada.'}
                  </p>
                  {series?.genres && series.genres.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/[0.08]">
                      {series.genres.map((g) => (
                        <span
                          key={g}
                          className="font-mono text-[10px] text-white/65 px-2 py-0.5 border border-white/15 rounded"
                        >
                          {g}
                        </span>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      flushProgressSnapshot(true);
                      onExit();
                    }}
                    className="w-full py-2.5 rounded-lg border border-white/15 hover:border-[var(--color-primary)] text-xs font-medium cursor-pointer transition-colors"
                  >
                    Abrir página completa da obra
                  </button>
                </div>
              )}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* In-Reader Comments Drawer (desktop right panel / mobile bottom sheet) */}
      <AnimatePresence>
        {commentsDrawerOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={barTransition}
              onClick={() => setCommentsDrawerOpen(false)}
              className="fixed inset-0 z-[55] bg-black/50 backdrop-blur-[1px]"
            />
            <motion.aside
              initial={prefersReduced ? { opacity: 0 } : isNarrowScreen ? { y: '100%' } : { x: '100%' }}
              animate={prefersReduced ? { opacity: 1 } : { x: 0, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : isNarrowScreen ? { y: '100%' } : { x: '100%' }}
              transition={barTransition}
              className={
                isNarrowScreen
                  ? 'fixed inset-x-0 bottom-0 z-[60] max-h-[82vh] rounded-t-2xl bg-[var(--color-background)] text-[var(--color-text)] border-t border-[var(--color-border-strong)] shadow-2xl flex flex-col overflow-hidden'
                  : 'fixed top-0 right-0 bottom-0 z-[60] w-[420px] max-w-[92vw] bg-[var(--color-background)] text-[var(--color-text)] border-l border-[var(--color-border-strong)] shadow-2xl flex flex-col overflow-hidden'
              }
            >
              <div className="px-4 py-3 border-b border-[var(--color-border)] flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--color-text-muted)]">
                    Cap. {String(currentChapter?.number ?? 1).padStart(2, '0')} · {series?.title}
                  </div>
                  <div className="font-display text-base font-semibold truncate">
                    Comentários do capítulo
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCommentsDrawerOpen(false)}
                  aria-label="Fechar comentários"
                  className="p-2 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-hover)] cursor-pointer"
                >
                  <X size={17} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-4 py-4">
                <ChapterCommentsSection
                  seriesId={seriesId}
                  chapterId={chapterId}
                  inDrawer
                  title="Discussão"
                  onRequireAuth={onRequireAuth}
                />
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Private Note Drawer */}
      <AnimatePresence>
        {noteOpen && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={barTransition}
            className="fixed bottom-20 right-4 z-[60] w-80 max-w-[calc(100vw-32px)] rounded-xl bg-[var(--color-surface)] border border-[#D9A441]/45 p-4 shadow-2xl space-y-3 text-[var(--color-text)]"
          >
            <div className="flex items-center justify-between">
              <span className="font-display text-xs font-bold text-[#D9A441] flex items-center gap-1.5">
                <StickyNote size={14} />
                Nota Privada · Página {currentPage}
              </span>
              <button
                type="button"
                onClick={() => setNoteOpen(false)}
                className="text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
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
              className="w-full text-xs p-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[#D9A441] resize-none"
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
        className="fixed bottom-0 left-0 right-0 z-50 px-4 py-3 bg-[#101114]/92 text-[#F2EFE9] backdrop-blur-xl border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3 text-xs"
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!prevChapter}
            onClick={() => {
              if (prevChapter) {
                flushProgressSnapshot(true);
                onChangeChapter(prevChapter.id);
              }
            }}
            className="px-2.5 py-1.5 rounded-lg border border-white/15 hover:border-white/30 disabled:opacity-35 cursor-pointer transition-colors"
          >
            Cap. Anterior
          </button>
          <button
            type="button"
            disabled={!nextChapter}
            onClick={() => {
              if (nextChapter) {
                flushProgressSnapshot(true);
                onChangeChapter(nextChapter.id);
              }
            }}
            className="px-2.5 py-1.5 rounded-lg border border-white/15 hover:border-white/30 disabled:opacity-35 cursor-pointer transition-colors"
          >
            Próximo Cap.
          </button>
        </div>

        <div className="flex-1 max-w-md flex items-center gap-3 min-w-[200px]">
          <button
            type="button"
            disabled={(effectiveMode === 'RTL' ? currentPage >= totalPages : currentPage <= 1) || effectiveMode === 'WEBTOON'}
            onClick={effectiveMode === 'RTL' ? goNext : goPrev}
            className="p-1.5 rounded-lg border border-white/15 hover:border-white/30 disabled:opacity-35 cursor-pointer transition-colors"
            aria-label={effectiveMode === 'RTL' ? 'Próxima página' : 'Página anterior'}
          >
            <ChevronLeft size={15} />
          </button>

          <div className="flex-1 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-mono text-white/60 tabular-nums">
              <span>
                Pág. {totalPages > 0 ? currentPage : 0}/{totalPages}
              </span>
              <span>
                {pagesRemaining === 0
                  ? 'Fim do capítulo'
                  : `Faltam ${pagesRemaining} pág. (~${estimatedMinutesLeft} min)`}
              </span>
            </div>
            {effectiveMode !== 'WEBTOON' && totalPages > 1 ? (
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
            ) : (
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full w-full origin-left bg-[var(--color-primary)] transition-transform duration-300 motion-reduce:transition-none"
                  style={{ transform: `scaleX(${progressRatio})` }}
                />
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={(effectiveMode === 'RTL' ? currentPage <= 1 : currentPage >= totalPages) || effectiveMode === 'WEBTOON'}
            onClick={effectiveMode === 'RTL' ? goPrev : goNext}
            className="p-1.5 rounded-lg border border-white/15 hover:border-white/30 disabled:opacity-35 cursor-pointer transition-colors"
            aria-label={effectiveMode === 'RTL' ? 'Página anterior' : 'Próxima página'}
          >
            <ChevronRight size={15} />
          </button>
        </div>

        <div className="hidden sm:flex items-center gap-1.5 font-mono text-[11px] text-white/60 tabular-nums">
          <Timer size={13} className="text-[var(--color-primary)]" />
          <span>
            {Math.floor(readingSeconds / 60)}m {String(readingSeconds % 60).padStart(2, '0')}s
          </span>
        </div>
      </motion.footer>
    </div>
  );
};
