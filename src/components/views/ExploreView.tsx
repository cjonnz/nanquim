import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Search,
  SlidersHorizontal,
  LayoutGrid,
  List as ListIcon,
  Star,
  X,
} from 'lucide-react';
import { Series, SeriesFormat, SeriesStatus } from '../../types';
import { SERIES_FORMATS, getFormatMeta, resolveSeriesFormat } from '../../utils/seriesFormat';
import { yomiStorage } from '../../services/storage';
import { useAuth } from '../../hooks/useAuth';
import { AdSlot } from '../ui/AdSlot';
import { EditorialCard } from '../ui/EditorialCard';
import { EditorialCover } from '../ui/EditorialCover';
import { EmptyCatalogArt } from '../ui/EmptyCatalogArt';

interface ExploreViewProps {
  initialGenre?: string;
  initialFormat?: SeriesFormat;
  onSelectSeries: (seriesId: string) => void;
  adSenseReady?: boolean;
}

const RECENT_SEARCHES_KEY = 'yomi_recent_searches';

function getSeriesYear(series: Series): number | null {
  const source = series.created_at || series.updated_at;
  if (!source) return null;
  const parsed = new Date(source);
  const year = parsed.getFullYear();
  return Number.isFinite(year) && year >= 1900 && year <= 2100 ? year : null;
}

function getStatusLabel(status: SeriesStatus): string {
  if (status === 'FINALIZADO') return 'Concluído';
  if (status === 'HIATO') return 'Hiato';
  return 'Em andamento';
}

const STATUS_OPTIONS: { value: string; label: string }[] = [
  { value: 'ALL', label: 'Todos' },
  { value: 'EM_LANCAMENTO', label: 'Em andamento' },
  { value: 'FINALIZADO', label: 'Concluído' },
  { value: 'HIATO', label: 'Hiato' },
];

export const ExploreView: React.FC<ExploreViewProps> = ({
  initialGenre,
  initialFormat,
  onSelectSeries,
  adSenseReady = false,
}) => {
  const { isStaff, canManageCatalog } = useAuth();
  const canReadDrafts = isStaff && canManageCatalog;
  const [seriesList, setSeriesList] = useState<Series[]>(() => yomiStorage.getSeries());
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFormat, setSelectedFormat] = useState<'ALL' | SeriesFormat>(initialFormat || 'ALL');
  const [selectedGenre, setSelectedGenre] = useState<string>(initialGenre || 'ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedYear, setSelectedYear] = useState<string>('ALL');
  const [selectedAuthor, setSelectedAuthor] = useState<string>('ALL');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'RECENT' | 'RATING' | 'VIEWS' | 'TITLE'>('RECENT');
  const [viewMode, setViewMode] = useState<'GRID' | 'LIST'>('GRID');
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    setSelectedGenre(initialGenre || 'ALL');
  }, [initialGenre]);

  useEffect(() => {
    if (initialFormat) setSelectedFormat(initialFormat);
  }, [initialFormat]);

  useEffect(() => {
    const sync = () => setSeriesList(yomiStorage.getSeries());
    const unsub = yomiStorage.subscribe(sync);
    void yomiStorage.syncCatalogFromFirestore(canReadDrafts);
    return () => unsub();
  }, [canReadDrafts]);

  const publishedList = useMemo(
    () => seriesList.filter((s) => s.published || canReadDrafts),
    [seriesList, canReadDrafts],
  );

  const availableGenres = useMemo(() => {
    const set = new Set<string>();
    publishedList.forEach((s) => s.genres?.forEach((g) => set.add(g)));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [publishedList]);

  const availableAuthors = useMemo(() => {
    const set = new Set<string>();
    publishedList.forEach((s) => {
      if (s.author) set.add(s.author);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [publishedList]);

  const availableLanguages = useMemo(() => {
    const set = new Set<string>();
    publishedList.forEach((s) => {
      if (s.language) set.add(s.language);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [publishedList]);

  const availableYears = useMemo(() => {
    const set = new Set<number>();
    publishedList.forEach((s) => {
      const year = getSeriesYear(s);
      if (year !== null) set.add(year);
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [publishedList]);

  const formatCounts = useMemo(() => {
    const counts: Record<'ALL' | SeriesFormat, number> = {
      ALL: publishedList.length,
      MANGA: 0,
      HQ: 0,
      MANHWA: 0,
    };
    publishedList.forEach((s) => {
      counts[resolveSeriesFormat(s)] += 1;
    });
    return counts;
  }, [publishedList]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {
      ALL: publishedList.length,
      EM_LANCAMENTO: 0,
      FINALIZADO: 0,
      HIATO: 0,
    };
    publishedList.forEach((s) => {
      counts[s.status] = (counts[s.status] || 0) + 1;
    });
    return counts;
  }, [publishedList]);

  const handleSaveRecentSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    const next = [clean, ...recentSearches.filter((t) => t !== clean)].slice(0, 6);
    setRecentSearches(next);
    try {
      localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return publishedList
      .filter((s) => {
        if (q) {
          const match =
            s.title.toLowerCase().includes(q) ||
            s.author.toLowerCase().includes(q) ||
            s.synopsis.toLowerCase().includes(q) ||
            s.genres.some((g) => g.toLowerCase().includes(q));
          if (!match) return false;
        }
        if (selectedFormat !== 'ALL' && resolveSeriesFormat(s) !== selectedFormat) return false;
        if (selectedGenre !== 'ALL' && !s.genres.includes(selectedGenre)) return false;
        if (selectedStatus !== 'ALL' && s.status !== (selectedStatus as SeriesStatus)) return false;
        if (selectedYear !== 'ALL') {
          const year = getSeriesYear(s);
          if (year === null || String(year) !== selectedYear) return false;
        }
        if (selectedAuthor !== 'ALL' && s.author !== selectedAuthor) return false;
        if (selectedLanguage !== 'ALL' && s.language !== selectedLanguage) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'RATING') return (b.rating_avg || 0) - (a.rating_avg || 0);
        if (sortBy === 'VIEWS') return (b.views_count || 0) - (a.views_count || 0);
        if (sortBy === 'TITLE') return a.title.localeCompare(b.title);
        return b.updated_at.localeCompare(a.updated_at);
      });
  }, [
    publishedList,
    searchQuery,
    selectedFormat,
    selectedGenre,
    selectedStatus,
    selectedYear,
    selectedAuthor,
    selectedLanguage,
    sortBy,
  ]);

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedFormat('ALL');
    setSelectedGenre('ALL');
    setSelectedStatus('ALL');
    setSelectedYear('ALL');
    setSelectedAuthor('ALL');
    setSelectedLanguage('ALL');
    setSortBy('RECENT');
  };

  const hasActiveFilters =
    Boolean(searchQuery) ||
    selectedFormat !== 'ALL' ||
    selectedGenre !== 'ALL' ||
    selectedStatus !== 'ALL' ||
    selectedYear !== 'ALL' ||
    selectedAuthor !== 'ALL' ||
    selectedLanguage !== 'ALL';

  return (
    <div className="space-y-7 pb-16">
      {/* Editorial Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--color-border)] pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-wide text-[var(--color-text)]">
              Explorar Catálogo
            </h1>
            <span className="font-jp text-xs text-[var(--color-gold)]/75 tracking-[0.2em]">探</span>
          </div>
          <p className="text-xs sm:text-sm text-[var(--color-text-muted)]">
            Mangás, HQs e Manhwas — filtre por formato, gênero, status, ano, autor e idioma
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] w-fit">
          {([
            { id: 'GRID', label: 'Grade', icon: LayoutGrid },
            { id: 'LIST', label: 'Lista', icon: ListIcon },
          ] as const).map((item) => {
            const Icon = item.icon;
            const active = viewMode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setViewMode(item.id)}
                className={`relative px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active ? 'text-white' : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="explore-view-mode"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-lg bg-[var(--color-primary)]"
                  />
                )}
                <Icon size={13} className="relative z-10" />
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Search & Filters */}
      <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/85 p-4 sm:p-5 space-y-4">
        {/* Format Tabs: Todos / Mangás / HQs / Manhwas */}
        <div
          role="tablist"
          aria-label="Filtrar por formato"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--color-background)] border border-[var(--color-border)] w-fit"
        >
          {([
            { id: 'ALL', label: 'Todos' },
            ...SERIES_FORMATS.map((f) => ({ id: f.id, label: f.plural })),
          ] as { id: 'ALL' | SeriesFormat; label: string }[]).map((tab) => {
            const active = selectedFormat === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setSelectedFormat(tab.id)}
                className={`relative px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active ? 'text-white font-semibold' : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="explore-format-tab"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-lg bg-[var(--color-primary)]"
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

        <div className="relative">
          <Search size={16} className="absolute left-3.5 top-3 text-[var(--color-text-muted)]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSaveRecentSearch(searchQuery);
            }}
            placeholder="Buscar por título, autor, gênero ou sinopse..."
            className="w-full text-sm pl-10 pr-4 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)]/75 focus:outline-none focus:border-[var(--color-primary)]/65 transition-colors"
          />
        </div>

        {recentSearches.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-text-muted)]">
            <span>Buscas recentes:</span>
            {recentSearches.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => setSearchQuery(term)}
                className="px-2.5 py-1 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[var(--color-primary)]/55 text-[var(--color-text)] cursor-pointer transition-colors"
              >
                {term}
              </button>
            ))}
          </div>
        )}

        {/* Publication Status Segmented Control with layoutId */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-0.5">
          <span className="text-xs font-medium text-[var(--color-text-muted)] shrink-0">
            Status:
          </span>
          <div
            role="group"
            aria-label="Filtrar por status de publicação"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--color-background)] border border-[var(--color-border)] w-fit"
          >
            {STATUS_OPTIONS.map((opt) => {
              const active = selectedStatus === opt.value;
              const count = statusCounts[opt.value] || 0;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedStatus(opt.value)}
                  className={`relative px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active ? 'text-white font-semibold' : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="explore-status-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-lg bg-[var(--color-primary)]"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                  <span
                    className={`relative z-10 ml-1.5 font-mono text-[10px] tabular-nums ${
                      active ? 'text-white/85' : 'text-[var(--color-text-muted)]/70'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Select Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <select
            aria-label="Filtrar por gênero"
            value={selectedGenre}
            onChange={(e) => setSelectedGenre(e.target.value)}
            className="text-xs px-3 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)]/65"
          >
            <option value="ALL">Todos os Gêneros</option>
            {availableGenres.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>

          <select
            aria-label="Filtrar por ano"
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="text-xs px-3 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)]/65 font-mono"
          >
            <option value="ALL">Todos os Anos</option>
            {availableYears.map((year) => (
              <option key={year} value={String(year)}>{year}</option>
            ))}
          </select>

          <select
            aria-label="Filtrar por autor"
            value={selectedAuthor}
            onChange={(e) => setSelectedAuthor(e.target.value)}
            className="text-xs px-3 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)]/65"
          >
            <option value="ALL">Todos os Autores</option>
            {availableAuthors.map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>

          <select
            aria-label="Filtrar por idioma"
            value={selectedLanguage}
            onChange={(e) => setSelectedLanguage(e.target.value)}
            className="text-xs px-3 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)]/65"
          >
            <option value="ALL">Todos os Idiomas</option>
            {availableLanguages.map((lang) => (
              <option key={lang} value={lang}>{lang}</option>
            ))}
          </select>

          <select
            aria-label="Ordenar por"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="text-xs px-3 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)]/65"
          >
            <option value="RECENT">Mais Recentes</option>
            <option value="RATING">Melhor Avaliados</option>
            <option value="VIEWS">Mais Lidos</option>
            <option value="TITLE">Ordem Alfabética</option>
          </select>
        </div>

        <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)] pt-1">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
            <SlidersHorizontal size={13} />
            {filtered.length} {filtered.length === 1 ? 'resultado' : 'resultados'}
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="link-editorial text-[var(--color-primary)] cursor-pointer"
            >
              <X size={13} /> Limpar filtros
            </button>
          )}
        </div>
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <EmptyCatalogArt
          title="Nenhuma obra encontrada"
          description={
            publishedList.length === 0
              ? 'O catálogo publicado ainda não possui títulos cadastrados.'
              : 'Ajuste os filtros ou a busca para visualizar outros títulos do acervo.'
          }
          primaryLabel={hasActiveFilters ? 'Limpar filtros' : undefined}
          onPrimaryAction={hasActiveFilters ? resetFilters : undefined}
        />
      ) : viewMode === 'GRID' ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-5">
          {filtered.map((s, idx) => (
            <EditorialCard key={s.id} series={s} index={idx} onSelect={onSelectSeries} />
          ))}
        </div>
      ) : (
        <div className="divide-y divide-[var(--color-border)] border-y border-[var(--color-border)]">
          {filtered.map((s) => (
            <article
              key={s.id}
              onClick={() => onSelectSeries(s.id)}
              className="py-4 px-2 flex gap-4 cursor-pointer hover:bg-white/[0.025] transition-colors group"
            >
              <div className="w-16 h-24 rounded-lg overflow-hidden shrink-0 border border-[var(--color-border)]">
                <EditorialCover
                  title={s.title}
                  genre={s.genres?.[0]}
                  coverUrl={s.cover_url}
                  compact
                />
              </div>
              <div className="flex-1 min-w-0 space-y-1.5 my-auto">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-xl font-semibold truncate group-hover:text-[var(--color-primary)] transition-colors">
                    {s.title}
                  </h3>
                  <span className="inline-flex items-center gap-1 text-xs font-mono text-[var(--color-gold)] shrink-0">
                    <Star size={12} className="fill-[var(--color-gold)]" />
                    {s.rating_avg ? s.rating_avg.toFixed(1) : '—'}
                  </span>
                </div>
                <p className="font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums truncate">
                  {getFormatMeta(resolveSeriesFormat(s)).label} · {s.author} · {getStatusLabel(s.status)}
                  {getSeriesYear(s) !== null ? ` · ${getSeriesYear(s)}` : ''} · {s.language}
                  {s.genres.length > 0 ? ` · ${s.genres.join(' / ')}` : ''}
                </p>
                <p className="text-xs text-[var(--color-text-muted)] line-clamp-2 leading-relaxed">
                  {s.synopsis}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}

      <AdSlot adSenseReady={adSenseReady} />
    </div>
  );
};
