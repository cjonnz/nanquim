import React, { useMemo, useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Series, SeriesFormat } from '../../types';
import { yomiStorage } from '../../services/storage';
import { useAuth } from '../../hooks/useAuth';
import { EditorialCard } from '../ui/EditorialCard';
import { EmptyCatalogArt } from '../ui/EmptyCatalogArt';
import { SERIES_FORMATS, resolveSeriesFormat } from '../../utils/seriesFormat';

interface LibraryViewProps {
  onSelectSeries: (seriesId: string) => void;
  onOpenAuthModal: (notice?: string) => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  onSelectSeries,
  onOpenAuthModal,
}) => {
  const { isVisitor, isStaff, canManageCatalog } = useAuth();
  const canReadDrafts = isStaff && canManageCatalog;
  const [seriesList, setSeriesList] = useState<Series[]>(() => yomiStorage.getSeries());
  const [favorites, setFavorites] = useState<string[]>(() => yomiStorage.getFavorites());
  const [statusMap, setStatusMap] = useState<Record<string, string>>(() =>
    yomiStorage.getLibraryStatusMap(),
  );
  const [activeTab, setActiveTab] = useState<'ALL' | 'FAVORITES' | 'LENDO' | 'CONCLUIDO'>('ALL');
  const [formatFilter, setFormatFilter] = useState<'ALL' | SeriesFormat>('ALL');

  useEffect(() => {
    const sync = () => {
      setSeriesList(yomiStorage.getSeries());
      setFavorites(yomiStorage.getFavorites());
      setStatusMap(yomiStorage.getLibraryStatusMap());
    };
    const unsub = yomiStorage.subscribe(sync);
    void yomiStorage.syncCatalogFromFirestore(canReadDrafts);
    return () => unsub();
  }, [canReadDrafts]);

  const savedSeries = useMemo(
    () => seriesList.filter((s) => favorites.includes(s.id) || Boolean(statusMap[s.id])),
    [seriesList, favorites, statusMap],
  );

  const tabFiltered = useMemo(
    () =>
      savedSeries.filter((s) => {
        if (activeTab === 'FAVORITES') return favorites.includes(s.id);
        if (activeTab === 'LENDO') return statusMap[s.id] === 'LENDO';
        if (activeTab === 'CONCLUIDO') return statusMap[s.id] === 'CONCLUIDO';
        return true;
      }),
    [savedSeries, activeTab, favorites, statusMap],
  );

  const formatCounts = useMemo(() => {
    const counts: Record<SeriesFormat, number> = { MANGA: 0, HQ: 0, MANHWA: 0 };
    tabFiltered.forEach((s) => {
      counts[resolveSeriesFormat(s)] += 1;
    });
    return counts;
  }, [tabFiltered]);

  const filtered = useMemo(() => {
    if (formatFilter === 'ALL') return tabFiltered;
    return tabFiltered.filter((s) => resolveSeriesFormat(s) === formatFilter);
  }, [tabFiltered, formatFilter]);

  if (isVisitor) {
    return (
      <div className="max-w-xl mx-auto py-12">
        <EmptyCatalogArt
          title="Sua Biblioteca Pessoal"
          description="Entre com sua conta Google verificada para salvar suas obras favoritas e organizar seu progresso de leitura na nuvem."
          primaryLabel="Entrar com Google"
          onPrimaryAction={() =>
            onOpenAuthModal('Entre com sua conta Google para acessar sua biblioteca.')
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--color-border)] pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-wide text-[var(--color-text)]">
              Minha Biblioteca
            </h1>
            <span className="font-jp text-xs text-[var(--color-gold)]/75 tracking-[0.2em]">蔵</span>
          </div>
          <p className="text-xs sm:text-sm text-[var(--color-text-muted)] font-mono tabular-nums">
            {savedSeries.length} {savedSeries.length === 1 ? 'obra salva' : 'obras salvas'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] w-fit text-xs">
          {[
            { id: 'ALL', label: 'Todas' },
            { id: 'FAVORITES', label: 'Favoritas' },
            { id: 'LENDO', label: 'Lendo' },
            { id: 'CONCLUIDO', label: 'Concluídas' },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`relative px-3.5 py-1.5 rounded-lg font-medium cursor-pointer transition-colors ${
                  active ? 'text-white font-semibold' : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="library-tab-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-lg bg-[var(--color-primary)]"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Discreet Format Filter Strip (Mangá / HQ / Manhwa) */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
        {[
          { id: 'ALL' as const, label: 'Todos os formatos', count: tabFiltered.length, dot: null as string | null },
          ...SERIES_FORMATS.map((f) => ({
            id: f.id,
            label: f.plural,
            count: formatCounts[f.id],
            dot: f.dotColor,
          })),
        ].map((item) => {
          const active = formatFilter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setFormatFilter(item.id)}
              className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap border transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--color-primary)]/50 text-[var(--color-text)] bg-[var(--color-primary)]/12'
                  : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-white/20 bg-transparent'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="library-format-tab"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-lg bg-[var(--color-primary)]/12 border border-[var(--color-primary)]/45 pointer-events-none"
                />
              )}
              {item.dot && (
                <span
                  className="relative z-10 w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: item.dot }}
                />
              )}
              <span className="relative z-10">{item.label}</span>
              <span className="relative z-10 font-mono text-[10px] opacity-70 tabular-nums">
                {item.count}
              </span>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <EmptyCatalogArt
          title="Nenhuma obra nesta estante"
          description={
            formatFilter === 'ALL'
              ? 'Favorite títulos ou altere o status de leitura na página de uma obra para vê-la aqui.'
              : 'Nenhuma obra deste formato nesta aba da sua biblioteca.'
          }
        />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-5">
          {filtered.map((s, idx) => (
            <EditorialCard key={s.id} series={s} index={idx} onSelect={onSelectSeries} />
          ))}
        </div>
      )}
    </div>
  );
};
