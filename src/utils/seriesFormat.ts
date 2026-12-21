import { ReadingMode, Series, SeriesFormat } from '../types';

export interface SeriesFormatMeta {
  id: SeriesFormat;
  label: string;
  plural: string;
  shortLabel: string;
  defaultReadingMode: ReadingMode;
  badgeClass: string;
  dotColor: string;
}

export const SERIES_FORMATS: SeriesFormatMeta[] = [
  {
    id: 'MANGA',
    label: 'Mangá',
    plural: 'Mangás',
    shortLabel: 'MANGÁ',
    defaultReadingMode: 'RTL',
    badgeClass: 'border-[#E53935]/55 bg-[#101114]/84 text-[#FF8A80]',
    dotColor: '#E53935',
  },
  {
    id: 'HQ',
    label: 'HQ',
    plural: 'HQs',
    shortLabel: 'HQ',
    defaultReadingMode: 'LTR',
    badgeClass: 'border-[#D9A441]/55 bg-[#101114]/84 text-[#F0C975]',
    dotColor: '#D9A441',
  },
  {
    id: 'MANHWA',
    label: 'Manhwa',
    plural: 'Manhwas',
    shortLabel: 'MANHWA',
    defaultReadingMode: 'WEBTOON',
    badgeClass: 'border-[#8B74E8]/55 bg-[#101114]/84 text-[#C6B9FA]',
    dotColor: '#8B74E8',
  },
];

export const SERIES_FORMAT_MAP: Record<SeriesFormat, SeriesFormatMeta> = {
  MANGA: SERIES_FORMATS[0],
  HQ: SERIES_FORMATS[1],
  MANHWA: SERIES_FORMATS[2],
};

/**
 * Resolves a series format from explicit metadata or infers gracefully for legacy records.
 */
export function resolveSeriesFormat(series?: Partial<Series> | null): SeriesFormat {
  if (series?.format === 'MANGA' || series?.format === 'HQ' || series?.format === 'MANHWA') {
    return series.format;
  }
  const haystack = `${(series?.genres || []).join(' ')} ${series?.title || ''}`.toLowerCase();
  if (haystack.includes('manhwa') || haystack.includes('webtoon') || haystack.includes('corean')) {
    return 'MANHWA';
  }
  if (haystack.includes('hq') || haystack.includes('comic') || haystack.includes('quadrinho') || haystack.includes('dc') || haystack.includes('marvel')) {
    return 'HQ';
  }
  return 'MANGA';
}

export function getFormatMeta(format: SeriesFormat): SeriesFormatMeta {
  return SERIES_FORMAT_MAP[format];
}

export function getDefaultReadingModeForFormat(format: SeriesFormat): ReadingMode {
  return SERIES_FORMAT_MAP[format].defaultReadingMode;
}
