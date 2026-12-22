import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion, useScroll, useSpring } from 'motion/react';
import {
  Compass,
  BookMarked,
  User,
  Shield,
  Search,
  Bell,
  Home,
  X,
  Sparkles,
  Sun,
  Moon,
} from 'lucide-react';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { AppSettingsProvider, useAppSettings } from './hooks/useAppSettings';
import { ThemeProvider, useTheme } from './hooks/useTheme';
import { yomiStorage } from './services/storage';
import { isShowcaseId } from './data/showcaseCatalog';
import { HomeView } from './components/views/HomeView';
import { ExploreView } from './components/views/ExploreView';
import { SeriesDetailView } from './components/views/SeriesDetailView';
import { LibraryView } from './components/views/LibraryView';
import { RecommendationsView } from './components/views/RecommendationsView';
import { SuggestionsView } from './components/views/SuggestionsView';
import { ProfileView } from './components/views/ProfileView';
import { AdminView } from './components/views/AdminView';
import { ReaderEngine } from './components/reader/ReaderEngine';
import { AuthModal } from './components/auth/AuthModal';
import { NotificationDrawer } from './components/notifications/NotificationDrawer';
import { Toaster } from './components/ui/toaster';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { PageTransition } from './components/ui/PageTransition';
import { EditorialCover } from './components/ui/EditorialCover';
import { NanquimBrandLogo } from './components/ui/NanquimBrandLogo';
import { NotificationItem, Series, SeriesFormat } from './types';

type RouteState =
  | { view: 'HOME' }
  | { view: 'EXPLORE'; genre?: string; format?: SeriesFormat }
  | { view: 'LIBRARY' }
  | { view: 'RECOMMENDATIONS' }
  | { view: 'SUGGESTIONS' }
  | { view: 'PROFILE' }
  | { view: 'ADMIN' }
  | { view: 'SERIES'; seriesId: string }
  | { view: 'READER'; seriesId: string; chapterId: string; initialPage?: number };

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function parseHashRoute(): RouteState {
  const path = window.location.pathname.replace(/\/+$/, '');
  if (path === '/admin') return { view: 'ADMIN' };
  const hash = window.location.hash.replace(/^#\/?/, '');
  if (hash === 'explore') return { view: 'EXPLORE' };
  if (hash.startsWith('explore?')) {
    const params = new URLSearchParams(hash.slice('explore?'.length));
    const genre = params.get('genre') || undefined;
    const rawFormat = params.get('format')?.toUpperCase();
    const format: SeriesFormat | undefined =
      rawFormat === 'MANGA' || rawFormat === 'HQ' || rawFormat === 'MANHWA'
        ? rawFormat
        : undefined;
    return { view: 'EXPLORE', genre, format };
  }
  if (hash === 'library') return { view: 'LIBRARY' };
  if (hash === 'recommendations') return { view: 'RECOMMENDATIONS' };
  if (hash === 'suggestions') return { view: 'SUGGESTIONS' };
  if (hash === 'profile') return { view: 'PROFILE' };
  if (hash === 'admin') return { view: 'ADMIN' };
  if (hash.startsWith('series/')) {
    const id = safeDecode(hash.slice('series/'.length)).trim();
    if (id) return { view: 'SERIES', seriesId: id };
  }
  if (hash.startsWith('reader/')) {
    const parts = hash.slice('reader/'.length).split('/');
    if (parts.length >= 2 && parts[0] && parts[1]) {
      const parsedPage = Number(parts[2]);
      const safePage = Number.isFinite(parsedPage) && parsedPage >= 1 ? Math.floor(parsedPage) : 1;
      return {
        view: 'READER',
        seriesId: safeDecode(parts[0]),
        chapterId: safeDecode(parts[1]),
        initialPage: safePage,
      };
    }
  }
  return { view: 'HOME' };
}

const YomiShell: React.FC = () => {
  const { profile, isVisitor, isStaff, needsRegistration } = useAuth();
  const { settings: appSettings, setSettings: setAppSettings } = useAppSettings();
  const { theme, toggleTheme } = useTheme();
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scrollScaleX = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 32,
    restDelta: 0.001,
  });
  const [route, setRoute] = useState<RouteState>(() => parseHashRoute());
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>(() =>
    yomiStorage.getNotifications(),
  );
  const [dismissedNoticeText, setDismissedNoticeText] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const adSenseReady = Boolean(appSettings.adSenseReady);

  // Command Palette (Cmd+K / Ctrl+K)
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [catalog, setCatalog] = useState<Series[]>(() => yomiStorage.getSeries());
  const seriesScrollYRef = React.useRef<Record<string, number>>({});
  const pendingRestoreSeriesIdRef = React.useRef<string | null>(null);

  useEffect(() => {
    if (needsRegistration) {
      setAuthNotice('Conclua seu cadastro no NANQUIM escolhendo seu @apelido público único.');
      setAuthModalOpen(true);
    }
  }, [needsRegistration]);

  useEffect(() => {
    const onHash = () => {
      const next = parseHashRoute();
      if (next.view === 'SERIES' && seriesScrollYRef.current[next.seriesId] !== undefined) {
        pendingRestoreSeriesIdRef.current = next.seriesId;
      }
      setRoute(next);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const sync = () => {
      setNotifications(yomiStorage.getNotifications());
      setCatalog(yomiStorage.getSeries());
    };
    const unsub = yomiStorage.subscribe(sync);
    return () => unsub();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const navigate = useCallback((next: RouteState, options?: { restoreScroll?: boolean }) => {
    let nextHash = '#/';
    if (next.view === 'EXPLORE') {
      const qs = new URLSearchParams();
      if (next.genre) qs.set('genre', next.genre);
      if (next.format) qs.set('format', next.format);
      const q = qs.toString();
      nextHash = q ? `#/explore?${q}` : '#/explore';
    } else if (next.view === 'LIBRARY') nextHash = '#/library';
    else if (next.view === 'RECOMMENDATIONS') nextHash = '#/recommendations';
    else if (next.view === 'SUGGESTIONS') nextHash = '#/suggestions';
    else if (next.view === 'PROFILE') nextHash = '#/profile';
    else if (next.view === 'ADMIN') nextHash = '#/admin';
    else if (next.view === 'SERIES') {
      nextHash = `#/series/${encodeURIComponent(next.seriesId)}`;
      if (options?.restoreScroll) {
        pendingRestoreSeriesIdRef.current = next.seriesId;
      } else {
        delete seriesScrollYRef.current[next.seriesId];
      }
    }

    setRoute(next);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    if (next.view === 'SERIES' && options?.restoreScroll) {
      return;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    if (route.view === 'SERIES' && pendingRestoreSeriesIdRef.current === route.seriesId) {
      const savedY = seriesScrollYRef.current[route.seriesId] ?? 0;
      pendingRestoreSeriesIdRef.current = null;
      requestAnimationFrame(() => {
        window.scrollTo({ top: savedY, behavior: 'auto' });
      });
    }
  }, [route]);

  const openAuth = useCallback((notice?: string) => {
    setAuthNotice(notice || null);
    setAuthModalOpen(true);
  }, []);

  const handleOpenReader = useCallback(
    (seriesId: string, chapterId: string, initialPage = 1) => {
      if (appSettings.maintenance_mode && !isStaff) {
        return;
      }
      if (isVisitor && !isShowcaseId(chapterId)) {
        openAuth('Entre com sua conta Google verificada para abrir capítulos no leitor.');
        return;
      }
      if (route.view === 'SERIES' && route.seriesId === seriesId) {
        seriesScrollYRef.current[seriesId] = window.scrollY;
      }
      const safePage = Math.max(1, Math.floor(Number.isFinite(initialPage) ? initialPage : 1));
      const nextHash = `#/reader/${encodeURIComponent(seriesId)}/${encodeURIComponent(chapterId)}/${safePage}`;
      setRoute({ view: 'READER', seriesId, chapterId, initialPage: safePage });
      if (window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      }
    },
    [appSettings.maintenance_mode, isStaff, isVisitor, openAuth, route],
  );

  const handleChangeReaderChapter = useCallback(
    (seriesId: string, nextChapId: string) => {
      const nextHash = `#/reader/${encodeURIComponent(seriesId)}/${encodeURIComponent(nextChapId)}/1`;
      setRoute({
        view: 'READER',
        seriesId,
        chapterId: nextChapId,
        initialPage: 1,
      });
      // Replace history entry so browser Back returns cleanly to the series page
      if (window.history?.replaceState) {
        window.history.replaceState(null, '', nextHash);
      } else if (window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      }
    },
    [],
  );

  const handleSyncReaderPageUrl = useCallback(
    (seriesId: string, chapterId: string, page: number) => {
      const safePage = Math.max(1, Math.floor(Number.isFinite(page) ? page : 1));
      const nextHash = `#/reader/${encodeURIComponent(seriesId)}/${encodeURIComponent(chapterId)}/${safePage}`;
      if (window.location.hash !== nextHash && window.history?.replaceState) {
        window.history.replaceState(null, '', nextHash);
      }
    },
    [],
  );

  const unreadCount = notifications.filter((n) => !n.read).length;
  const cmdMatches = catalog.filter((s) =>
    s.title.toLowerCase().includes(cmdQuery.trim().toLowerCase()) ||
    s.author.toLowerCase().includes(cmdQuery.trim().toLowerCase()),
  );

  const canSeePanel = isStaff;
  const routeKey =
    route.view === 'SERIES'
      ? `SERIES-${route.seriesId}`
      : route.view === 'EXPLORE'
        ? `EXPLORE-${route.genre || 'ALL'}`
        : route.view;

  const isMaintenanceBlocked = Boolean(appSettings.maintenance_mode && !canSeePanel && route.view !== 'ADMIN');
  const noticeText = (appSettings.institutional_notice || '').trim();
  const showInstitutionalBanner = Boolean(noticeText && dismissedNoticeText !== noticeText);

  if (route.view === 'READER' && !isMaintenanceBlocked) {
    return (
      <>
        <ReaderEngine
          seriesId={route.seriesId}
          chapterId={route.chapterId}
          initialPage={route.initialPage}
          onExit={() => navigate({ view: 'SERIES', seriesId: route.seriesId }, { restoreScroll: true })}
          onChangeChapter={(nextChapId) => handleChangeReaderChapter(route.seriesId, nextChapId)}
          onPageChange={(page) => handleSyncReaderPageUrl(route.seriesId, route.chapterId, page)}
          onRequireAuth={() => openAuth('Entre com sua conta Google para usar este recurso.')}
        />
        <AuthModal
          isOpen={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          notice={authNotice}
          allowNewRegistrations={appSettings.allow_new_registrations}
        />
      </>
    );
  }

  const desktopNavItems: { id: RouteState['view']; label: string; route: RouteState }[] = [
    { id: 'HOME', label: 'Início', route: { view: 'HOME' } },
    { id: 'EXPLORE', label: 'Explorar', route: { view: 'EXPLORE' } },
    { id: 'RECOMMENDATIONS', label: 'Afinidade', route: { view: 'RECOMMENDATIONS' } },
    { id: 'LIBRARY', label: 'Biblioteca', route: { view: 'LIBRARY' } },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--color-background)] text-[var(--color-text)] relative">
      {/* Subtle fixed washi paper/film grain texture */}
      <div aria-hidden="true" className="yomi-washi-overlay fixed inset-0 z-[1]" />

      {/* Top Navbar (72px, refined 3-zone editorial bar) */}
      <header
        className={`sticky top-0 z-30 transition-all duration-200 ${
          scrolled || route.view !== 'HOME'
            ? 'border-b border-[var(--color-border)] bg-[var(--color-header-bg)] backdrop-blur-xl shadow-[var(--header-shadow)]'
            : 'border-b border-[var(--color-border)]/50 bg-[var(--color-header-bg-top)] backdrop-blur-md'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-[70px] flex items-center justify-between gap-4 sm:gap-6">
          {/* Zone 1: Interactive G-Pen nib brand wordmark */}
          <button
            type="button"
            onClick={() => navigate({ view: 'HOME' })}
            aria-label="NANQUIM — Ir para a página inicial"
            className="flex items-center cursor-pointer shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] transition-opacity hover:opacity-95"
          >
            <NanquimBrandLogo />
          </button>

          {/* Zone 2: Clean typographic navigation with shared layoutId underline */}
          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-7 text-[13.5px] font-medium"
          >
            {desktopNavItems.map((item) => {
              const isActive = route.view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.route)}
                  className={`relative py-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isActive
                      ? 'text-[var(--color-text)] font-semibold'
                      : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <motion.span
                      layoutId="yomi-desktop-nav-underline"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute bottom-0 left-0 right-0 h-[1.5px] bg-[var(--color-primary)] rounded-full"
                    />
                  )}
                </button>
              );
            })}

            {canSeePanel && (
              <button
                type="button"
                onClick={() => navigate({ view: 'ADMIN' })}
                className={`relative py-2 whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  route.view === 'ADMIN'
                    ? 'text-[var(--color-gold)] font-semibold'
                    : 'text-[var(--color-tagline)] hover:text-[var(--color-gold)]'
                }`}
              >
                <Shield size={13} />
                <span>Painel</span>
                {route.view === 'ADMIN' && (
                  <motion.span
                    layoutId="yomi-desktop-nav-underline"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute bottom-0 left-0 right-0 h-[1.5px] bg-[var(--color-gold)] rounded-full"
                  />
                )}
              </button>
            )}
          </nav>

          {/* Zone 3: Focused utility & account action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="h-9 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)] hover:bg-[var(--color-surface-hover)] hover:border-[var(--color-border-strong)] text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text)] inline-flex items-center gap-2 cursor-pointer transition-colors"
              title="Atalho rápido (Ctrl+K)"
            >
              <Search size={14} />
              <span className="hidden sm:inline">Buscar</span>
              <kbd className="hidden lg:inline text-[10px] font-mono opacity-75 px-1 py-0.5 rounded bg-[var(--color-surface-soft)] border border-[var(--color-border)]">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                toggleTheme({
                  clientX: rect.left + rect.width / 2,
                  clientY: rect.top + rect.height / 2,
                });
              }}
              aria-label={theme === 'dark' ? 'Mudar para modo claro (Papel Washi)' : 'Mudar para modo escuro (Nanquim)'}
              title={theme === 'dark' ? 'Modo Papel Washi (claro)' : 'Modo Nanquim (escuro)'}
              className="h-9 w-9 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)] hover:bg-[var(--color-surface-hover)] hover:border-[var(--color-border-strong)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] flex items-center justify-center cursor-pointer transition-colors"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={theme}
                  initial={prefersReduced ? { opacity: 0 } : { opacity: 0, rotate: -35, scale: 0.8 }}
                  animate={{ opacity: 1, rotate: 0, scale: 1 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, rotate: 35, scale: 0.8 }}
                  transition={{ duration: 0.16 }}
                  className="flex items-center justify-center"
                >
                  {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
                </motion.span>
              </AnimatePresence>
            </button>

            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              className="relative h-9 w-9 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)] hover:bg-[var(--color-surface-hover)] hover:border-[var(--color-border-strong)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] flex items-center justify-center cursor-pointer transition-colors"
              aria-label="Notificações"
            >
              <Bell size={15} />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[var(--color-primary)] text-[9.5px] font-mono font-semibold text-white flex items-center justify-center shadow">
                  {unreadCount}
                </span>
              )}
            </button>

            {isVisitor || !profile ? (
              <button
                type="button"
                onClick={() => openAuth()}
                className="btn-yomi-primary h-9 px-4 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Entrar
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate({ view: 'PROFILE' })}
                className="h-9 pl-1.5 pr-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)] hover:border-[var(--color-primary)]/55 text-[var(--color-text)] inline-flex items-center gap-2 text-xs font-medium cursor-pointer transition-colors"
              >
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={profile.username}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-lg object-cover"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-lg bg-[var(--color-primary-soft)] text-[var(--color-primary)] flex items-center justify-center">
                    <User size={13} />
                  </span>
                )}
                <span className="hidden sm:inline font-mono text-[11px]">@{profile.username}</span>
              </button>
            )}
          </div>
        </div>
        {/* Subtle editorial scroll ink-progress hairline */}
        <motion.div
          aria-hidden="true"
          style={{ scaleX: scrollScaleX }}
          className="absolute inset-x-0 bottom-0 h-[1.5px] origin-left bg-gradient-to-r from-[var(--color-primary)] via-[var(--color-primary)] to-[var(--color-gold)] pointer-events-none opacity-85"
        />
      </header>

      {showInstitutionalBanner && (
        <div
          role="status"
          className="relative z-[25] border-b border-[var(--color-border-strong)] bg-[var(--color-gold-soft)] text-[var(--color-text)] px-4 py-2 text-xs"
        >
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
            <p className="leading-snug flex-1 text-center font-medium">
              {noticeText}
            </p>
            <button
              type="button"
              onClick={() => setDismissedNoticeText(noticeText)}
              aria-label="Dispensar aviso"
              className="p-1 rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer shrink-0"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      )}

      {/* Active Route View with subtle editorial page transition */}
      <main
        className={`relative z-[2] flex-1 w-full mx-auto ${
          route.view === 'HOME' && !isMaintenanceBlocked
            ? 'max-w-7xl px-4 sm:px-6'
            : 'max-w-7xl px-4 sm:px-6 pt-7'
        }`}
      >
        {isMaintenanceBlocked ? (
          <div className="max-w-xl mx-auto py-16 px-4">
            <div className="rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-8 text-center space-y-4">
              <Shield size={36} className="mx-auto text-[var(--color-gold)]" />
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-text)]">
                NANQUIM em Manutenção
              </h1>
              <p className="text-xs sm:text-sm text-[var(--color-text-muted)] leading-relaxed">
                {noticeText || 'Estamos realizando ajustes programados no catálogo e na plataforma. Voltamos em breve.'}
              </p>
              {isVisitor && (
                <button
                  type="button"
                  onClick={() => openAuth('Acesso reservado à equipe editorial durante a manutenção.')}
                  className="btn-yomi-primary h-9 px-4 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Acesso da equipe
                </button>
              )}
            </div>
          </div>
        ) : (
        <AnimatePresence mode="wait" initial={false}>
          <PageTransition routeKey={routeKey}>
            {route.view === 'HOME' && (
              <HomeView
                onSelectSeries={(seriesId) => navigate({ view: 'SERIES', seriesId })}
                onOpenReader={handleOpenReader}
                onNavigateExplore={(genre) => navigate({ view: 'EXPLORE', genre })}
                onNavigateLibrary={() => navigate({ view: 'LIBRARY' })}
                onNavigateRecommendations={() => navigate({ view: 'RECOMMENDATIONS' })}
                onNavigateProfile={() => navigate({ view: 'PROFILE' })}
                onNavigateAdmin={canSeePanel ? () => navigate({ view: 'ADMIN' }) : undefined}
                onOpenAuthModal={openAuth}
                adSenseReady={adSenseReady}
              />
            )}
            {route.view === 'EXPLORE' && (
              <ExploreView
                initialGenre={route.genre}
                initialFormat={route.format}
                onSelectSeries={(seriesId) => navigate({ view: 'SERIES', seriesId })}
                adSenseReady={adSenseReady}
              />
            )}
            {route.view === 'SERIES' && (
              <SeriesDetailView
                seriesId={route.seriesId}
                onBack={() => navigate({ view: 'EXPLORE' })}
                onOpenReader={handleOpenReader}
                onOpenAuthModal={openAuth}
              />
            )}
            {route.view === 'LIBRARY' && (
              <LibraryView
                onSelectSeries={(seriesId) => navigate({ view: 'SERIES', seriesId })}
                onOpenAuthModal={openAuth}
              />
            )}
            {route.view === 'RECOMMENDATIONS' && (
              <RecommendationsView
                onSelectSeries={(seriesId) => navigate({ view: 'SERIES', seriesId })}
                onOpenReader={handleOpenReader}
              />
            )}
            {route.view === 'SUGGESTIONS' && (
              <SuggestionsView
                onRequireAuth={() => openAuth('Entre com sua conta Google para enviar ou votar.')}
              />
            )}
            {route.view === 'PROFILE' && (
              <ProfileView
                onOpenReader={handleOpenReader}
                onOpenAuthModal={openAuth}
                onSelectSeries={(seriesId) => navigate({ view: 'SERIES', seriesId })}
                onNavigateRecommendations={() => navigate({ view: 'RECOMMENDATIONS' })}
              />
            )}
            {route.view === 'ADMIN' && <AdminView onSettingsChanged={setAppSettings} />}
          </PageTransition>
        </AnimatePresence>
        )}
      </main>

      {/* Mobile Bottom Nav with shared layoutId indicator (respects 15% cap) */}
      <nav
        aria-label="Navegação móvel"
        className="md:hidden sticky bottom-0 z-30 border-t border-[var(--color-border)] bg-[var(--color-header-bg)] backdrop-blur-xl px-2 py-1.5 flex items-center justify-around text-[10.5px]"
      >
        {[
          { id: 'HOME', label: 'Início', icon: Home },
          { id: 'EXPLORE', label: 'Explorar', icon: Compass },
          { id: 'LIBRARY', label: 'Biblioteca', icon: BookMarked },
          { id: 'PROFILE', label: 'Perfil', icon: User },
          ...(canSeePanel ? [{ id: 'ADMIN', label: 'Painel', icon: Shield }] : []),
        ].map((item) => {
          const Icon = item.icon;
          const active = route.view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate({ view: item.id as RouteState['view'] } as RouteState)}
              className={`relative flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-xl cursor-pointer transition-colors ${
                active
                  ? item.id === 'ADMIN'
                    ? 'text-[var(--color-gold)]'
                    : 'text-[var(--color-primary)]'
                  : item.id === 'ADMIN'
                    ? 'text-[var(--color-gold)]/75'
                    : 'text-[var(--color-text-muted)]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="yomi-mobile-nav-indicator"
                  transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                  className={`absolute top-0 left-3 right-3 h-[2px] rounded-full ${
                    item.id === 'ADMIN' ? 'bg-[var(--color-gold)]' : 'bg-[var(--color-primary)]'
                  }`}
                />
              )}
              <Icon size={17} />
              <span className="font-medium">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Official Editorial Footer */}
      <footer className="relative z-[2] border-t border-[var(--color-border)] bg-[var(--color-footer-bg)] py-10 px-4 sm:px-6 mt-12">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <img
              src="/assets/brand/symbol/nanquim-symbol.svg"
              alt="NANQUIM"
              className="w-11 h-11 rounded-xl shrink-0 border border-[var(--color-border)]"
            />
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <img
                  src={
                    theme === 'dark'
                      ? '/assets/brand/logo/nanquim-wordmark-dark.svg'
                      : '/assets/brand/logo/nanquim-wordmark-light.svg'
                  }
                  alt="NANQUIM"
                  className="h-5 w-auto"
                />
                <span className="yomi-hanko w-5 h-5 text-[10px] font-semibold">墨</span>
              </div>
              <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-[var(--color-tagline)] pl-[1px]">
                MANGÁS <span className="text-[var(--color-primary)]">·</span> HQS{' '}
                <span className="text-[var(--color-primary)]">·</span> MANHWAS
              </p>
            </div>
          </div>

          <nav
            aria-label="Links do rodapé"
            className="flex flex-wrap items-center justify-center gap-6 text-xs text-[var(--color-text-muted)]"
          >
            <button
              type="button"
              onClick={() => navigate({ view: 'HOME' })}
              className="link-editorial hover:text-[var(--color-text)] transition-colors cursor-pointer"
            >
              Início
            </button>
            <button
              type="button"
              onClick={() => navigate({ view: 'EXPLORE' })}
              className="link-editorial hover:text-[var(--color-text)] transition-colors cursor-pointer"
            >
              Explorar
            </button>
            <button
              type="button"
              onClick={() => navigate({ view: 'LIBRARY' })}
              className="link-editorial hover:text-[var(--color-text)] transition-colors cursor-pointer"
            >
              Biblioteca
            </button>
            <button
              type="button"
              onClick={() => navigate({ view: 'RECOMMENDATIONS' })}
              className="link-editorial hover:text-[var(--color-text)] transition-colors cursor-pointer"
            >
              Afinidade
            </button>
            <button
              type="button"
              onClick={() => navigate({ view: 'SUGGESTIONS' })}
              className="link-editorial hover:text-[var(--color-text)] transition-colors cursor-pointer"
            >
              Sugestões
            </button>
          </nav>
        </div>

        <div className="max-w-7xl mx-auto mt-7 pt-5 border-t border-[var(--color-border)] flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[var(--color-text-muted)]">
          <span className="font-mono">© {new Date().getFullYear()} NANQUIM</span>
          <span className="font-mono text-[10px] tracking-[0.2em] text-[var(--color-gold)]">
            TINTA · QUADRO · HISTÓRIA
          </span>
        </div>
      </footer>

      {/* Animated Command Palette (⌘K) */}
      <AnimatePresence>
        {cmdOpen && (
          <motion.div
            key="cmd-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setCmdOpen(false)}
            className="fixed inset-0 z-50 flex items-start justify-center pt-20 p-4 bg-[var(--color-backdrop)] backdrop-blur-xs"
          >
            <motion.div
              key="cmd-dialog"
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -6 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-2xl bg-[var(--color-modal-bg)] border border-[var(--color-border-strong)] overflow-hidden shadow-2xl backdrop-blur-xl"
            >
              <div className="flex items-center gap-2.5 px-4 py-3.5 border-b border-[var(--color-border)]">
                <Search size={16} className="text-[var(--color-primary)] shrink-0" />
                <input
                  autoFocus
                  type="text"
                  value={cmdQuery}
                  onChange={(e) => setCmdQuery(e.target.value)}
                  placeholder="Buscar obra, autor ou comando..."
                  className="flex-1 bg-transparent text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:outline-none"
                />
                <kbd className="text-[10px] font-mono text-[var(--color-text-muted)] px-1.5 py-0.5 rounded bg-[var(--color-surface-soft)] border border-[var(--color-border)]">
                  ESC
                </kbd>
                <button
                  type="button"
                  onClick={() => setCmdOpen(false)}
                  aria-label="Fechar busca"
                  className="text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer p-1"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="max-h-80 overflow-y-auto p-2 space-y-1 text-xs">
                {canSeePanel && (
                  <button
                    type="button"
                    onClick={() => {
                      navigate({ view: 'ADMIN' });
                      setCmdOpen(false);
                    }}
                    className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-[var(--color-gold-soft)] flex items-center justify-between text-[var(--color-gold)] cursor-pointer transition-colors"
                  >
                    <span className="inline-flex items-center gap-2 font-medium">
                      <Shield size={14} /> Abrir Painel Editorial
                    </span>
                    <span className="font-mono text-[10px] opacity-80">
                      {isStaff ? 'STAFF' : 'ADMIN'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    navigate({ view: 'RECOMMENDATIONS' });
                    setCmdOpen(false);
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-[var(--color-surface-hover)] flex items-center justify-between text-[var(--color-text)] cursor-pointer transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    <Sparkles size={14} className="text-[var(--color-primary)]" /> Ver Afinidade NANQUIM
                  </span>
                  <span className="font-mono text-[10px] text-[var(--color-text-muted)]">IR</span>
                </button>

                {cmdMatches.length > 0 && (
                  <div className="pt-1.5 mt-1 border-t border-[var(--color-border)] space-y-1">
                    {cmdMatches.slice(0, 8).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          navigate({ view: 'SERIES', seriesId: s.id });
                          setCmdOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-[var(--color-surface-hover)] flex items-center gap-3 cursor-pointer transition-colors"
                      >
                        <div className="w-8 h-11 rounded-md overflow-hidden shrink-0">
                          <EditorialCover
                            title={s.title}
                            genre={s.genres?.[0]}
                            coverUrl={s.cover_url}
                            compact
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-display text-sm font-semibold truncate text-[var(--color-text)]">
                            {s.title}
                          </div>
                          <div className="font-mono text-[10px] text-[var(--color-text-muted)] truncate">
                            {s.author}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {cmdQuery.trim() && cmdMatches.length === 0 && (
                  <p className="py-6 text-center text-xs text-[var(--color-text-muted)]">
                    Nenhuma obra encontrada para “{cmdQuery}”.
                  </p>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <NotificationDrawer
        isOpen={notifOpen}
        onClose={() => setNotifOpen(false)}
        notifications={notifications}
        onMarkRead={(id) => yomiStorage.markNotificationRead(id)}
        onMarkAllRead={() => yomiStorage.markAllNotificationsRead()}
        onOpenSeries={(seriesId) => navigate({ view: 'SERIES', seriesId })}
      />

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        notice={authNotice}
        allowNewRegistrations={appSettings.allow_new_registrations}
      />

      <Toaster />
    </div>
  );
};

export function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <AppSettingsProvider>
            <YomiShell />
          </AppSettingsProvider>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
