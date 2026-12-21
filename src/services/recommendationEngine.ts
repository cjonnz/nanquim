import { Series } from '../types';
import { yomiStorage } from './storage';

export interface RecommendedSeries {
  series: Series;
  score: number;
  reasons: string[];
}

export const recommendationEngine = {
  getPersonalizedRecommendations(allSeries: Series[], userId?: string, maxResults = 12): RecommendedSeries[] {
    const publishedSeries = allSeries.filter((s) => s.published);
    if (publishedSeries.length === 0) return [];

    const progresses = yomiStorage.getReadingProgress(undefined, userId);
    const favIds = new Set(yomiStorage.getFavorites());
    const readSeriesIds = new Set(progresses.map((p) => p.series_id));
    const genreWeight = new Map<string, number>();

    publishedSeries.forEach((s) => {
      const weight = (readSeriesIds.has(s.id) ? 2 : 0) + (favIds.has(s.id) ? 3 : 0);
      if (weight > 0) {
        s.genres.forEach((g) => genreWeight.set(g, (genreWeight.get(g) || 0) + weight));
      }
    });

    return publishedSeries
      .filter((s) => !readSeriesIds.has(s.id))
      .map((series) => {
        const reasons: string[] = [];
        let score = (series.rating_avg || 0) * 10 + Math.min(25, (series.views_count || 0) / 100);

        const matchedGenres = series.genres.filter((g) => (genreWeight.get(g) || 0) > 0);
        if (matchedGenres.length > 0) {
          score += matchedGenres.reduce((sum, g) => sum + (genreWeight.get(g) || 0) * 8, 0);
          reasons.push(`Combina com seu gosto por ${matchedGenres.slice(0, 2).join(' e ')}`);
        }
        if (series.status === 'FINALIZADO') {
          score += 5;
          reasons.push('Obra completa pronta para maratonar');
        }
        if (reasons.length === 0) {
          reasons.push(series.genres.length > 0 ? `Destaque em ${series.genres[0]}` : 'Catálogo NANQUIM');
        }

        return { series, score: Math.round(score), reasons };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, maxResults);
  },
};
