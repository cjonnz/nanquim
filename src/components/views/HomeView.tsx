import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { BookOpen, Compass, ArrowRight, Star } from 'lucide-react';
import { Series, SeriesFormat } from '../../types';
import { SERIES_FORMATS, getFormatMeta, resolveSeriesFormat } from '../../utils/seriesFormat';
import { yomiStorage } from '../../services/storage';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import { HomeBadgesWidget } from '../badges/HomeBadgesWidget';
import { AdSlot } from '../ui/AdSlot';
import { EditorialCover } from '../ui/EditorialCover';
import { EditorialCard } from '../ui/EditorialCard';
import { EmptyCatalogArt } from '../ui/EmptyCatalogArt';

import heroDarkDesktop from '../../assets/images/nanquim_hero_dark_desktop_1797841690055.jpg';
import heroDarkMobile from '../../assets/images/nanquim_hero_dark_mobile_1797841689412.jpg';
import heroLightDesktop from '../../assets/images/nanquim_hero_light_desktop_1797841690115.jpg';

interface HomeViewProps {
  onSelectSeries: (seriesId: string) => void;
  onOpenReader: (seriesId: string, chapterId: string, initialPage?: number) => void;
  onNavigateExplore: (genre?: string) => void;
  onNavigateLibrary: () => void;
  onNavigateRecommendations: () => void;
  onNavigateProfile: () => void;
  onNavigateAdmin?: () => void;
  onOpenAuthModal: (notice?: string) => void;
  adSenseReady?: boolean;
}

const FORMAT_ACTIVE_BG: Record<'ALL' | SeriesFormat, string> = {
  ALL: 'var(--color-primary)',
  MANGA: 'var(--color-primary)',
  HQ: 'var(--color-gold)',
  MANHWA: 'var(--color-manhwa)',
};

export const HomeView: React.FC<HomeViewProps> = ({
  onSelectSeries,
  onOpenReader,
  onNavigateExplore,
  onNavigateLibrary,
  onNavigateProfile,
  onNavigateAdmin,
  onOpenAuthModal,
  adSenseReady = false,
}) => {
  const { user, isVisitor, isStaff, canManageCatalog, isOwnerEmailMatch } = useAuth();
  const { theme } = useTheme();
  const canReadDrafts = isStaff && canManageCatalog;
  const prefersReduced = useReducedMotion();
  const heroRef = useRef<HTMLElement>(null);

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const bgY = useTransform(scrollYProgress, [0, 1], ['0%', prefersReduced ? '0%' : '10%']);
  const bgScale = useTransform(scrollYProgress, [0, 1], [1, prefersReduced ? 1 : 1.045]);

  const [seriesList, setSeriesList] = useState<Series[]>(() => yomiStorage.getSeries());
  const [syncing, setSyncing] = useState(false);
  const [formatTab, setFormatTab] = useState<'ALL' | SeriesFormat>('ALL');
  const [heroIndex, setHeroIndex] = useState(0);

  useEffect(() => {
    const sync = () => setSeriesList(yomiStorage.getSeries());
    const unsub = yomiStorage.subscribe(sync);
    setSyncing(true);
    void yomiStorage.syncCatalogFromFirestore(canReadDrafts).finally(() => setSyncing(false));
    return () => unsub();
  }, [canReadDrafts]);

  const publishedSeries = useMemo(
    () => seriesList.filter((s) => s.published || canReadDrafts),
    [seriesList, canReadDrafts],
  );

  const formatCounts = useMemo(() => {
    const counts: Record<'ALL' | SeriesFormat, number> = {
      ALL: publishedSeries.length,
      MANGA: 0,
      HQ: 0,
      MANHWA: 0,
    };
    publishedSeries.forEach((s) => {
      counts[resolveSeriesFormat(s)] += 1;
    });
    return counts;
  }, [publishedSeries]);

  const displayedSeries = useMemo(
    () =>
      formatTab === 'ALL'
        ? publishedSeries
        : publishedSeries.filter((s) => resolveSeriesFormat(s) === formatTab),
    [publishedSeries, formatTab],
  );

  const featuredSlides = useMemo(() => {
    if (publishedSeries.length === 0) return [];
    return [...publishedSeries]
      .sort((a, b) => (b.rating_avg || 0) - (a.rating_avg || 0))
      .slice(0, 3);
  }, [publishedSeries]);

  const activeSpotlight = featuredSlides[heroIndex % Math.max(1, featuredSlides.length)] || null;

  useEffect(() => {
    if (featuredSlides.length <= 1 || prefersReduced) return;
    const timer = window.setInterval(() => {
      setHeroIndex((idx) => (idx + 1) % featuredSlides.length);
    }, 7500);
    return () => window.clearInterval(timer);
  }, [featuredSlides.length, prefersReduced]);

  const recentProgress =
    !isVisitor && user ? yomiStorage.getReadingProgress(undefined, user.uid).slice(0, 4) : [];

  const latestUpdates = useMemo(
    () =>
      [...publishedSeries]
        .sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''))
        .slice(0, 6),
    [publishedSeries],
  );

  const realGenres = useMemo(() => {
    const counts = new Map<string, number>();
    publishedSeries.forEach((s) =>
      s.genres?.forEach((g) => counts.set(g, (counts.get(g) || 0) + 1)),
    );
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12);
  }, [publishedSeries]);

  const canOpenAdmin = Boolean(onNavigateAdmin && (isStaff || isOwnerEmailMatch));
  const isLight = theme === 'light';

  return (
    <div className="space-y-14 pb-16">
      {/* Bespoke NANQUIM Printmaker Hero Plate */}
      <section
        ref={heroRef}
        className={`relative overflow-hidden transition-colors duration-300 ${
          isLight
            ? 'mt-5 sm:mt-7 rounded-2xl border border-[var(--color-border-strong)] bg-[#F6F2EA] min-h-[480px] sm:min-h-[520px] lg:h-[550px] shadow-[0_24px_56px_-36px_rgba(23,22,20,0.28)]'
            : 'w-screen left-1/2 -translate-x-1/2 bg-[#101114] min-h-[510px] sm:min-h-[550px] lg:h-[590px]'
        } flex items-end md:items-center`}
      >
        {/* Printmaker crop marks in Light Mode (Papel Washi edition feel) */}
        {isLight && (
          <>
            <span aria-hidden="true" className="nanquim-crop-mark top-3 left-3 border-t border-l z-20" />
            <span aria-hidden="true" className="nanquim-crop-mark top-3 right-3 border-t border-r z-20" />
            <span aria-hidden="true" className="nanquim-crop-mark bottom-3 left-3 border-b border-l z-20" />
            <span aria-hidden="true" className="nanquim-crop-mark bottom-3 right-3 border-b border-r z-20" />
          </>
        )}

        {/* Parallax editorial ink artwork — matched cleanly to Dark or Light mode */}
        <motion.div
          style={{ y: bgY, scale: bgScale }}
          className="absolute inset-0 w-full h-full will-change-transform"
        >
          {isLight ? (
            <img
              src={heroLightDesktop}
              alt="Mesa de desenho em papel washi com pranchas de quadrinhos em nanquim, pincéis e bico de pena"
              className="w-full h-full object-cover object-[76%_center] md:object-right"
            />
          ) : (
            <picture className="block w-full h-full">
              <source media="(max-width: 767px)" srcSet={heroDarkMobile} />
              <img
                src={heroDarkDesktop}
                alt="Mesa de desenho com bico de pena G-Pen, páginas de mangá, HQ e manhwa em nanquim com respingo vermelho-laca"
                className="w-full h-full object-cover object-[50%_10%] md:object-[78%_center]"
              />
            </picture>
          )}
        </motion.div>

        {/* Subtle comic halftone texture fading over the negative space */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 nanquim-halftone z-[2] ${
            isLight ? 'opacity-45' : 'opacity-35'
          }`}
        />

        {/* Measured editorial scrims dissolving any seam smoothly into the canvas */}
        {isLight ? (
          <>
            <div
              aria-hidden="true"
              className="absolute inset-0 z-[3] bg-gradient-to-t from-[#F6F2EA] via-[#F6F2EA]/78 to-[#F6F2EA]/25 md:bg-gradient-to-r md:from-[#F6F2EA] md:via-[#F6F2EA]/94 md:to-transparent md:w-[68%]"
            />
            <div
              aria-hidden="true"
              className="hidden md:block absolute inset-y-0 left-[44%] w-24 z-[3] bg-gradient-to-r from-[#F6F2EA] to-transparent"
            />
          </>
        ) : (
          <>
            <div
              aria-hidden="true"
              className="absolute inset-0 z-[3] bg-gradient-to-t from-[#101114] via-[#101114]/72 to-[#101114]/15 md:bg-gradient-to-r md:from-[#101114] md:via-[#101114]/78 md:to-transparent"
            />
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-28 z-[4] bg-gradient-to-t from-[#101114] to-transparent"
            />
          </>
        )}

        {/* Foreground Hero Typography */}
        <div
          className={`relative z-10 w-full ${
            isLight ? 'px-6 sm:px-10 lg:px-12 py-12 md:py-0' : 'max-w-7xl mx-auto px-4 sm:px-6 py-12 md:py-0'
          }`}
        >
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-lg space-y-5"
          >
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="yomi-hanko w-6 h-6 text-[12px] font-semibold">墨</span>
                <span className="font-mono text-[10.5px] uppercase tracking-[0.22em] text-[var(--color-gold)]">
                  Mangás · HQs · Manhwas
                </span>
              </div>

              <div className="space-y-2">
                <h1 className="font-display text-5xl sm:text-6xl lg:text-[74px] font-bold leading-[0.94] tracking-[0.06em] text-[var(--color-text)]">
                  NANQUIM
                </h1>
                <div
                  aria-hidden="true"
                  className="h-[2.5px] w-44 sm:w-56 rounded-full bg-gradient-to-r from-[var(--color-primary)] via-[var(--color-primary)]/80 to-[var(--color-gold)]"
                />
              </div>

              <p className="font-mono text-[11px] sm:text-xs font-medium uppercase tracking-[0.22em] text-[var(--color-tagline)]">
                TINTA <span className="text-[var(--color-primary)] px-1">·</span> QUADRO{' '}
                <span className="text-[var(--color-primary)] px-1">·</span> HISTÓRIA
              </p>
            </div>

            <p className="text-sm sm:text-[15.5px] text-[var(--color-text)]/88 leading-relaxed max-w-md">
              Sua biblioteca editorial para ler, colecionar e descobrir mangás, HQs e manhwas em um só lugar.
            </p>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigateExplore()}
                className="btn-yomi-primary px-6 py-3 rounded-xl text-xs font-semibold uppercase tracking-[0.11em] inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Compass size={15} />
                <span>Explorar Catálogo</span>
              </button>
              <button
                type="button"
                onClick={onNavigateLibrary}
                className="btn-yomi-ghost px-6 py-3 rounded-xl text-xs font-semibold uppercase tracking-[0.11em] inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <span>Minha Biblioteca</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Continue Reading (authenticated readers with real progress) */}
      {recentProgress.length > 0 && (
        <section className="space-y-5">
          <div className="flex items-end justify-between border-b border-[var(--color-border)] pb-3">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-wide flex items-center gap-3">
              <BookOpen size={20} className="text-[var(--color-primary)]" />
              <span>Continuar Lendo</span>
            </h2>
            <span className="font-jp text-[11px] text-[var(--color-gold)] tracking-[0.2em]">続</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {recentProgress.map((prog) => {
              const s = publishedSeries.find((item) => item.id === prog.series_id);
              if (!s) return null;
              const chap = yomiStorage.getChapterById(prog.chapter_id);
              return (
                <button
                  key={prog.id}
                  type="button"
                  onClick={() => onOpenReader(s.id, prog.chapter_id, prog.page)}
                  className="text-left rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-primary)]/55 p-3.5 flex gap-3.5 transition-all duration-200 cursor-pointer group hover:-translate-y-0.5"
                >
                  <div className="w-14 h-20 rounded-lg overflow-hidden shrink-0 nanquim-book-frame border border-[var(--color-border)]">
                    <EditorialCover
                      title={s.title}
                      genre={s.genres?.[0]}
                      coverUrl={s.cover_url}
                      compact
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-2 my-auto">
                    <h3 className="font-display text-base font-semibold truncate text-[var(--color-text)] group-hover:text-[var(--color-primary)] transition-colors">
                      {s.title}
                    </h3>
                    <p className="font-mono text-[10.5px] text-[var(--color-text-muted)] tabular-nums">
                      Cap. {String(chap?.number ?? 1).padStart(2, '0')} · Pág. {prog.page}
                    </p>
                    <div className="h-1 rounded-full bg-[var(--color-border-strong)] overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[var(--color-primary)] to-[var(--color-gold)]"
                        style={{ width: `${prog.percentage}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Rotating Editorial Lead Spotlight */}
      {activeSpotlight && (
        <section className="space-y-5">
          <div className="flex items-end justify-between border-b border-[var(--color-border)] pb-3 gap-4">
            <div className="flex items-baseline gap-3">
              <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-wide">
                Curadoria em Destaque
              </h2>
              <span className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-[var(--color-gold)] hidden sm:inline">
                Edição Principal
              </span>
            </div>

            {featuredSlides.length > 1 ? (
              <div className="flex items-center gap-1.5" role="tablist" aria-label="Destaques">
                {featuredSlides.map((slide, idx) => {
                  const active = idx === heroIndex % featuredSlides.length;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-label={`Destaque ${idx + 1}: ${slide.title}`}
                      onClick={() => setHeroIndex(idx)}
                      className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                        active
                          ? 'w-7 bg-[var(--color-primary)]'
                          : 'w-2 bg-[var(--color-border-strong)] hover:bg-[var(--color-text-muted)]'
                      }`}
                    />
                  );
                })}
              </div>
            ) : (
              <span className="font-jp text-xs text-[var(--color-gold)] tracking-[0.2em]">選</span>
            )}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeSpotlight.id}
              initial={prefersReduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              onClick={() => onSelectSeries(activeSpotlight.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectSeries(activeSpotlight.id);
                }
              }}
              className="group relative overflow-hidden rounded-2xl border border-[var(--color-border)] hover:border-[var(--color-primary)]/50 bg-[var(--color-surface)] p-5 sm:p-8 flex flex-col md:flex-row gap-6 sm:gap-8 cursor-pointer transition-colors"
            >
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 nanquim-halftone opacity-45" />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-16 -top-16 w-72 h-72 rounded-full bg-[var(--color-primary-soft)] blur-3xl"
              />

              <div className="relative z-10 w-36 sm:w-44 md:w-48 aspect-[3/4] rounded-xl overflow-hidden shrink-0 mx-auto md:mx-0 nanquim-book-frame border border-[var(--color-border)] shadow-[0_22px_40px_-20px_rgba(0,0,0,0.42)] dark:shadow-[0_22px_40px_-20px_rgba(0,0,0,0.9)]">
                <EditorialCover
                  title={activeSpotlight.title}
                  author={activeSpotlight.author}
                  genre={activeSpotlight.genres?.[0]}
                  coverUrl={activeSpotlight.cover_url}
                  imgClassName="group-hover:scale-105 transition-transform duration-500"
                />
              </div>

              <div className="relative z-10 flex-1 flex flex-col justify-center space-y-4 text-center md:text-left">
                <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5 text-[11px] font-mono text-[var(--color-text-muted)]">
                  <span className={`px-1.5 py-0.5 rounded-[5px] border text-[9.5px] font-semibold tracking-[0.1em] ${getFormatMeta(resolveSeriesFormat(activeSpotlight)).badgeClass}`}>
                    {getFormatMeta(resolveSeriesFormat(activeSpotlight)).shortLabel}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[var(--color-gold)]">
                    <Star size={12} className="fill-current" />
                    {activeSpotlight.rating_avg ? activeSpotlight.rating_avg.toFixed(1) : '—'}
                  </span>
                  <span aria-hidden="true" className="opacity-40">·</span>
                  <span>{activeSpotlight.author}</span>
                  {activeSpotlight.genres?.[0] && (
                    <>
                      <span aria-hidden="true" className="opacity-40">·</span>
                      <span>{activeSpotlight.genres[0]}</span>
                    </>
                  )}
                  <span aria-hidden="true" className="opacity-40">·</span>
                  <span>{activeSpotlight.chapters_count || 0} capítulos</span>
                </div>

                <h3 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-text)] group-hover:text-[var(--color-primary)] transition-colors leading-tight">
                  {activeSpotlight.title}
                </h3>

                <p className="text-sm text-[var(--color-tagline)] leading-relaxed max-w-2xl line-clamp-3 mx-auto md:mx-0">
                  {activeSpotlight.synopsis || 'Abra a página da obra para explorar os capítulos publicados.'}
                </p>

                <div className="pt-1 flex items-center justify-center md:justify-start gap-4">
                  <span className="btn-yomi-primary px-5 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-[0.1em] inline-flex items-center gap-2">
                    <span>Abrir Obra</span>
                    <ArrowRight size={14} />
                  </span>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </section>
      )}

      {/* Published Catalog Grid with Format-Tinted Tabs */}
      <section className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--color-border)] pb-3">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-wide">
              Obras em Destaque
            </h2>
            <p className="font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums mt-0.5">
              {syncing && displayedSeries.length === 0
                ? 'Sincronizando catálogo...'
                : `${displayedSeries.length} ${displayedSeries.length === 1 ? 'obra disponível' : 'obras disponíveis'}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div
              role="group"
              aria-label="Filtrar obras por formato"
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] text-xs"
            >
              {([
                { id: 'ALL', label: 'Todos' },
                ...SERIES_FORMATS.map((f) => ({ id: f.id, label: f.plural })),
              ] as { id: 'ALL' | SeriesFormat; label: string }[]).map((tab) => {
                const active = formatTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFormatTab(tab.id)}
                    className={`relative px-3 py-1.5 rounded-lg font-medium cursor-pointer transition-colors whitespace-nowrap ${
                      active ? 'text-white font-semibold' : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="home-format-tab"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-lg"
                        style={{ backgroundColor: FORMAT_ACTIVE_BG[tab.id] }}
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                    <span
                      className={`relative z-10 ml-1.5 font-mono text-[10px] tabular-nums ${
                        active ? 'text-white/85' : 'text-[var(--color-text-muted)]/70'
                      }`}
                    >
                      {formatCounts[tab.id]}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => onNavigateExplore()}
              className="link-editorial text-xs font-semibold text-[var(--color-primary)] cursor-pointer whitespace-nowrap"
            >
              Ver tudo <ArrowRight size={14} />
            </button>
          </div>
        </div>

        {syncing && displayedSeries.length === 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-5" aria-busy="true">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="space-y-2.5">
                <div className="aspect-[3/4] rounded-[14px] nanquim-skeleton border border-[var(--color-border)]" />
                <div className="h-4 w-3/4 rounded nanquim-skeleton" />
                <div className="h-3 w-1/2 rounded nanquim-skeleton" />
              </div>
            ))}
          </div>
        ) : displayedSeries.length === 0 ? (
          <EmptyCatalogArt
            title={
              formatTab === 'ALL'
                ? 'Nenhuma obra publicada ainda'
                : `Nenhum(a) ${getFormatMeta(formatTab).label} publicado(a)`
            }
            description={
              formatTab === 'ALL'
                ? 'Quando os primeiros lançamentos forem publicados pela equipe editorial, eles ganharão destaque aqui no acervo do NANQUIM.'
                : 'Troque de aba para explorar os outros formatos disponíveis no acervo.'
            }
            primaryLabel={
              formatTab !== 'ALL'
                ? 'Ver todos os formatos'
                : canOpenAdmin
                  ? 'Abrir Painel Editorial'
                  : 'Explorar Catálogo'
            }
            onPrimaryAction={
              formatTab !== 'ALL'
                ? () => setFormatTab('ALL')
                : canOpenAdmin
                  ? onNavigateAdmin
                  : () => onNavigateExplore()
            }
            showAdminIcon={formatTab === 'ALL' && canOpenAdmin}
          />
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-5">
            {displayedSeries.slice(0, 10).map((series, idx) => (
              <EditorialCard
                key={`${formatTab}-${series.id}`}
                series={series}
                index={idx}
                rank={idx < 3 ? idx + 1 : undefined}
                onSelect={onSelectSeries}
              />
            ))}
          </div>
        )}
      </section>

      {/* Organized Segment Shelves (Mangás · HQs · Manhwas) */}
      {formatTab === 'ALL' &&
        SERIES_FORMATS.filter((fmt) => formatCounts[fmt.id] > 0).length >= 2 && (
          <section className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {SERIES_FORMATS.map((fmt) => {
                const items = publishedSeries.filter((s) => resolveSeriesFormat(s) === fmt.id);
                if (items.length === 0) return null;
                const meta = getFormatMeta(fmt.id);
                return (
                  <div
                    key={fmt.id}
                    className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/80 p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border)] pb-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: meta.dotColor }}
                        />
                        <h3 className="font-display text-xl font-semibold text-[var(--color-text)] truncate">
                          {fmt.plural}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setFormatTab(fmt.id)}
                        className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[var(--color-text-muted)] hover:text-[var(--color-primary)] cursor-pointer shrink-0"
                      >
                        Ver {items.length} →
                      </button>
                    </div>

                    <div className="space-y-3">
                      {items.slice(0, 3).map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => onSelectSeries(s.id)}
                          className="w-full text-left flex items-center gap-3.5 p-2 -mx-2 rounded-xl hover:bg-[var(--color-surface-soft)] transition-colors cursor-pointer group"
                        >
                          <div className="w-12 h-16 rounded-lg overflow-hidden shrink-0 nanquim-book-frame border border-[var(--color-border)]">
                            <EditorialCover
                              title={s.title}
                              genre={s.genres?.[0]}
                              coverUrl={s.cover_url}
                              compact
                            />
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="font-display text-base font-semibold truncate text-[var(--color-text)] group-hover:text-[var(--color-primary)] transition-colors">
                              {s.title}
                            </p>
                            <p className="text-[11px] text-[var(--color-text-muted)] truncate">
                              {s.author}
                            </p>
                            <p className="font-mono text-[10.5px] text-[var(--color-gold)] tabular-nums">
                              {s.chapters_count || 0} cap. ·{' '}
                              {s.status === 'FINALIZADO'
                                ? 'Finalizado'
                                : s.status === 'HIATO'
                                  ? 'Hiato'
                                  : 'Em lançamento'}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

      {/* Latest Updates (refined hairline index list) */}
      {latestUpdates.length > 0 && (
        <section className="space-y-5">
          <div className="flex items-end justify-between border-b border-[var(--color-border)] pb-3">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-wide">
              Últimas Atualizações
            </h2>
            <span className="font-jp text-xs text-[var(--color-gold)] tracking-[0.2em]">新</span>
          </div>
          <div className="divide-y divide-[var(--color-border)] border-y border-[var(--color-border)]">
            {latestUpdates.map((series, idx) => (
              <button
                key={series.id}
                type="button"
                onClick={() => onSelectSeries(series.id)}
                className="w-full py-3.5 px-2 flex items-center gap-4 text-left hover:bg-[var(--color-surface-soft)] transition-colors cursor-pointer group"
              >
                <span className="hidden sm:block font-mono text-xs text-[var(--color-text-muted)]/70 w-6 shrink-0 tabular-nums">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <div className="w-11 h-14 rounded-lg overflow-hidden shrink-0 nanquim-book-frame border border-[var(--color-border)]">
                  <EditorialCover
                    title={series.title}
                    genre={series.genres?.[0]}
                    coverUrl={series.cover_url}
                    compact
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-0.5">
                  <h3 className="font-display text-lg font-semibold truncate text-[var(--color-text)] group-hover:text-[var(--color-primary)] transition-colors">
                    {series.title}
                  </h3>
                  <p className="font-mono text-[11px] text-[var(--color-text-muted)] truncate tabular-nums">
                    {getFormatMeta(resolveSeriesFormat(series)).label} · {series.author} · {series.chapters_count || 0} cap. ·{' '}
                    {series.status === 'FINALIZADO'
                      ? 'Concluído'
                      : series.status === 'HIATO'
                        ? 'Hiato'
                        : 'Em andamento'}
                  </p>
                </div>
                <ArrowRight
                  size={15}
                  className="text-[var(--color-text-muted)] group-hover:text-[var(--color-primary)] group-hover:translate-x-1 shrink-0 transition-all"
                />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Explore by Genre (routes straight to filtered ExploreView) */}
      {realGenres.length > 0 && (
        <section className="space-y-5">
          <div className="flex items-end justify-between border-b border-[var(--color-border)] pb-3">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-wide">
              Explorar por Gênero
            </h2>
            <span className="font-jp text-xs text-[var(--color-gold)] tracking-[0.2em]">類</span>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {realGenres.map(([genre, count]) => (
              <button
                key={genre}
                type="button"
                onClick={() => onNavigateExplore(genre)}
                className="btn-yomi-ghost px-4 py-2 rounded-xl text-xs font-medium cursor-pointer"
              >
                <span>{genre}</span>
                <span className="ml-2 font-mono text-[10.5px] text-[var(--color-gold)] tabular-nums">
                  {String(count).padStart(2, '0')}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      <HomeBadgesWidget
        onOpenProfile={onNavigateProfile}
        onOpenAuthModal={() => onOpenAuthModal()}
      />

      <AdSlot adSenseReady={adSenseReady} />
    </div>
  );
};
