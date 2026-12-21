import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Series } from '../../types';
import { yomiStorage } from '../../services/storage';
import { recommendationEngine } from '../../services/recommendationEngine';
import { useAuth } from '../../hooks/useAuth';
import { EditorialCover } from '../ui/EditorialCover';
import { EmptyCatalogArt } from '../ui/EmptyCatalogArt';

interface RecommendationsViewProps {
  onSelectSeries: (seriesId: string) => void;
  onOpenReader: (seriesId: string, chapterId: string, initialPage?: number) => void;
}

export const RecommendationsView: React.FC<RecommendationsViewProps> = ({
  onSelectSeries,
  onOpenReader,
}) => {
  const { user, isStaff, canManageCatalog } = useAuth();
  const canReadDrafts = isStaff && canManageCatalog;
  const [seriesList, setSeriesList] = useState<Series[]>(() => yomiStorage.getSeries());

  useEffect(() => {
    const sync = () => setSeriesList(yomiStorage.getSeries());
    const unsub = yomiStorage.subscribe(sync);
    void yomiStorage.syncCatalogFromFirestore(canReadDrafts);
    return () => unsub();
  }, [canReadDrafts]);

  const recs = recommendationEngine.getPersonalizedRecommendations(seriesList, user?.uid, 12);

  const handleOpenSeriesOrFirstChapter = async (seriesId: string) => {
    const chapters = await yomiStorage.syncSeriesChapters(seriesId, canReadDrafts);
    if (chapters.length > 0) {
      onOpenReader(seriesId, chapters[0].id, 1);
    } else {
      onSelectSeries(seriesId);
    }
  };

  return (
    <div className="space-y-7 pb-16">
      <div className="border-b border-[var(--color-border)] pb-5 space-y-1">
        <div className="flex items-center gap-2.5">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-wide text-[var(--color-text)]">
            Afinidade NANQUIM
          </h1>
          <span className="font-jp text-xs text-[var(--color-gold)]/75 tracking-[0.2em]">縁</span>
        </div>
        <p className="text-xs sm:text-sm text-[var(--color-text-muted)]">
          Sugestões selecionadas a partir dos gêneros e obras reais que você lê no catálogo
        </p>
      </div>

      {recs.length === 0 ? (
        <EmptyCatalogArt
          title="Sem novas recomendações no momento"
          description="Conforme você explorar e ler obras no catálogo, novas sugestões aparecerão aqui."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {recs.map(({ series, reasons }) => (
            <div
              key={series.id}
              className="group rounded-2xl border border-[var(--color-border)] hover:border-[var(--color-primary)]/50 bg-[var(--color-surface)]/85 p-4 flex gap-4 transition-colors"
            >
              <button
                type="button"
                onClick={() => onSelectSeries(series.id)}
                className="w-20 h-28 rounded-xl overflow-hidden shrink-0 cursor-pointer border border-[var(--color-border)]"
              >
                <EditorialCover
                  title={series.title}
                  genre={series.genres?.[0]}
                  coverUrl={series.cover_url}
                  compact
                />
              </button>

              <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <h3
                    onClick={() => onSelectSeries(series.id)}
                    className="font-display text-xl font-semibold truncate group-hover:text-[var(--color-primary)] cursor-pointer transition-colors"
                  >
                    {series.title}
                  </h3>
                  <p className="text-xs text-[var(--color-text-muted)] leading-relaxed line-clamp-2">
                    {reasons[0]}
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleOpenSeriesOrFirstChapter(series.id)}
                    className="btn-yomi-primary px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    Abrir <ArrowRight size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectSeries(series.id)}
                    className="link-editorial text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
                  >
                    Detalhes
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
