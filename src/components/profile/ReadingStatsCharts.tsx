import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, PieChart } from 'lucide-react';
import { Series } from '../../types';
import { yomiStorage } from '../../services/storage';

interface ReadingStatsChartsProps {
  userId: string;
  allSeries: Series[];
  totalMinutes: number;
}

type RangeKey = '7D' | '30D' | '6M';

interface TimeBucket {
  key: string;
  label: string;
  fullLabel: string;
  minutes: number;
  chapters: number;
  trackedMinutes: number;
  estimatedMinutes: number;
}

interface GenreSlice {
  genre: string;
  value: number;
  percentage: number;
  color: string;
  seriesCount: number;
}

const GENRE_COLORS = [
  'var(--color-primary)',
  'var(--color-manhwa)',
  '#38BDF8',
  '#F59E0B',
  '#34D399',
  '#A78BFA',
];

function formatMinutesLabel(minutes: number): string {
  if (minutes >= 60) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  return `${minutes} min`;
}

function toDateKey(date: Date): string {
  return date.toISOString().split('T')[0];
}

function buildRoundedMax(rawMax: number): number {
  if (rawMax <= 0) return 30;
  if (rawMax <= 20) return Math.ceil(rawMax / 5) * 5;
  if (rawMax <= 60) return Math.ceil(rawMax / 15) * 15;
  if (rawMax <= 180) return Math.ceil(rawMax / 30) * 30;
  return Math.ceil(rawMax / 60) * 60;
}

export const ReadingStatsCharts: React.FC<ReadingStatsChartsProps> = ({
  userId,
  allSeries,
  totalMinutes,
}) => {
  const [range, setRange] = useState<RangeKey>('7D');
  const [hoveredBarKey, setHoveredBarKey] = useState<string | null>(null);
  const [activeGenre, setActiveGenre] = useState<string | null>(null);
  const [storageVersion, setStorageVersion] = useState(0);

  useEffect(() => {
    const unsub = yomiStorage.subscribe(() => setStorageVersion((v) => v + 1));
    return () => unsub();
  }, []);

  const progresses = useMemo(
    () => (userId ? yomiStorage.getReadingProgress(undefined, userId) : []),
    [userId, storageVersion],
  );
  const dailyLoggedMinutes = useMemo(
    () => (userId ? yomiStorage.getDailyReadingMinutes(userId) : {}),
    [userId, storageVersion],
  );
  const favoriteIds = useMemo(() => yomiStorage.getFavorites(), [storageVersion]);

  const { buckets, hasAnyEstimate, hasAnyTracked } = useMemo(() => {
    const chaptersByDate = new Map<string, number>();
    const estimatedByDate = new Map<string, number>();

    progresses.forEach((p) => {
      const key = p.last_read_at ? p.last_read_at.split('T')[0] : '';
      if (!key) return;
      chaptersByDate.set(key, (chaptersByDate.get(key) || 0) + 1);
      estimatedByDate.set(key, (estimatedByDate.get(key) || 0) + (p.completed ? 12 : 6));
    });

    const today = new Date();
    let anyEstimate = false;
    let anyTracked = false;
    const result: TimeBucket[] = [];

    if (range === '7D' || range === '30D') {
      const totalDays = range === '7D' ? 7 : 30;
      for (let i = totalDays - 1; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        const key = toDateKey(d);
        const tracked = dailyLoggedMinutes[key] || 0;
        const estimated = tracked > 0 ? 0 : estimatedByDate.get(key) || 0;
        if (tracked > 0) anyTracked = true;
        if (estimated > 0) anyEstimate = true;
        const minutes = tracked > 0 ? tracked : estimated;
        const shortLabel =
          range === '7D'
            ? d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')
            : i % 5 === 0 || i === 0
              ? d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
              : '';
        result.push({
          key,
          label: shortLabel,
          fullLabel: d.toLocaleDateString('pt-BR', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          }),
          minutes,
          chapters: chaptersByDate.get(key) || 0,
          trackedMinutes: tracked,
          estimatedMinutes: estimated,
        });
      }
    } else {
      for (let i = 5; i >= 0; i--) {
        const monthDate = new Date(today.getFullYear(), today.getMonth() - i, 1);
        const prefix = `${monthDate.getFullYear()}-${String(monthDate.getMonth() + 1).padStart(2, '0')}`;
        let trackedSum = 0;
        let estSum = 0;
        let chSum = 0;

        Object.entries(dailyLoggedMinutes).forEach(([dateKey, mins]) => {
          if (dateKey.startsWith(prefix)) trackedSum += mins;
        });

        estimatedByDate.forEach((mins, dateKey) => {
          if (dateKey.startsWith(prefix) && !dailyLoggedMinutes[dateKey]) {
            estSum += mins;
          }
        });

        chaptersByDate.forEach((count, dateKey) => {
          if (dateKey.startsWith(prefix)) chSum += count;
        });

        if (trackedSum > 0) anyTracked = true;
        if (estSum > 0) anyEstimate = true;

        const label = monthDate
          .toLocaleDateString('pt-BR', { month: 'short' })
          .replace('.', '');
        result.push({
          key: prefix,
          label: label.charAt(0).toUpperCase() + label.slice(1),
          fullLabel: monthDate.toLocaleDateString('pt-BR', {
            month: 'long',
            year: 'numeric',
          }),
          minutes: trackedSum + estSum,
          chapters: chSum,
          trackedMinutes: trackedSum,
          estimatedMinutes: estSum,
        });
      }
    }

    return {
      buckets: result,
      hasAnyEstimate: anyEstimate,
      hasAnyTracked: anyTracked,
    };
  }, [dailyLoggedMinutes, progresses, range]);

  const maxMinutes = useMemo(
    () => buildRoundedMax(Math.max(0, ...buckets.map((b) => b.minutes))),
    [buckets],
  );

  const periodTotalMinutes = useMemo(
    () => buckets.reduce((sum, b) => sum + b.minutes, 0),
    [buckets],
  );

  const activeBucket = useMemo(
    () => buckets.find((b) => b.key === hoveredBarKey) || null,
    [buckets, hoveredBarKey],
  );

  const yTicks = useMemo(
    () => [maxMinutes, Math.round(maxMinutes / 2), 0],
    [maxMinutes],
  );

  const { genreSlices, genreSource } = useMemo((): {
    genreSlices: GenreSlice[];
    genreSource: 'READING' | 'FAVORITES' | 'EMPTY';
  } => {
    const seriesById = new Map(allSeries.map((s) => [s.id, s]));
    const scoreMap = new Map<string, { score: number; seriesIds: Set<string> }>();

    progresses.forEach((p) => {
      const series = seriesById.get(p.series_id);
      if (!series?.genres?.length) return;
      const weight = p.completed ? 2 : Math.max(1, (p.percentage || 0) / 50);
      series.genres.forEach((genre) => {
        const entry = scoreMap.get(genre) || { score: 0, seriesIds: new Set<string>() };
        entry.score += weight;
        entry.seriesIds.add(series.id);
        scoreMap.set(genre, entry);
      });
    });

    let source: 'READING' | 'FAVORITES' | 'EMPTY' = scoreMap.size > 0 ? 'READING' : 'EMPTY';

    if (scoreMap.size === 0 && favoriteIds.length > 0) {
      favoriteIds.forEach((sid) => {
        const series = seriesById.get(sid);
        if (!series?.genres?.length) return;
        series.genres.forEach((genre) => {
          const entry = scoreMap.get(genre) || { score: 0, seriesIds: new Set<string>() };
          entry.score += 1;
          entry.seriesIds.add(series.id);
          scoreMap.set(genre, entry);
        });
      });
      if (scoreMap.size > 0) source = 'FAVORITES';
    }

    if (scoreMap.size === 0) {
      return { genreSlices: [], genreSource: 'EMPTY' };
    }

    const sorted = Array.from(scoreMap.entries())
      .map(([genre, data]) => ({
        genre,
        score: data.score,
        seriesCount: data.seriesIds.size,
      }))
      .sort((a, b) => b.score - a.score);

    const top = sorted.slice(0, 5);
    const others = sorted.slice(5);
    if (others.length > 0) {
      const otherSeries = new Set<string>();
      let otherScore = 0;
      others.forEach((o) => {
        otherScore += o.score;
        const entry = scoreMap.get(o.genre);
        entry?.seriesIds.forEach((id) => otherSeries.add(id));
      });
      top.push({
        genre: 'Outros',
        score: otherScore,
        seriesCount: otherSeries.size,
      });
    }

    const totalScore = top.reduce((sum, item) => sum + item.score, 0) || 1;
    const slices: GenreSlice[] = top.map((item, idx) => ({
      genre: item.genre,
      value: Math.round(item.score * 10) / 10,
      percentage: Math.round((item.score / totalScore) * 100),
      color: GENRE_COLORS[idx % GENRE_COLORS.length],
      seriesCount: item.seriesCount,
    }));

    return { genreSlices: slices, genreSource: source };
  }, [allSeries, favoriteIds, progresses]);

  const highlightedGenre = useMemo(
    () =>
      genreSlices.find((g) => g.genre === activeGenre) || genreSlices[0] || null,
    [activeGenre, genreSlices],
  );

  // Donut geometry
  const donutSize = 156;
  const strokeWidth = 22;
  const radius = (donutSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const donutSegments = useMemo(() => {
    const total = genreSlices.reduce((sum, s) => sum + s.value, 0) || 1;
    let cumulativeOffset = 0;
    return genreSlices.map((slice) => {
      const frac = slice.value / total;
      const dashLength = Math.max(0, frac * circumference);
      const segment = {
        ...slice,
        dashArray: `${dashLength} ${Math.max(0, circumference - dashLength)}`,
        dashOffset: -cumulativeOffset,
      };
      cumulativeOffset += dashLength;
      return segment;
    });
  }, [circumference, genreSlices]);

  const hasReadingBars = periodTotalMinutes > 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Chart 1: Reading Time */}
      <section className="lg:col-span-7 rounded-2xl p-5 bg-[var(--color-surface)] border border-[var(--color-border)] flex flex-col justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--color-primary)]/15 text-[var(--color-primary)] flex items-center justify-center shrink-0">
              <BarChart3 size={18} />
            </div>
            <div>
              <h3 className="font-display font-bold text-base">Tempo de Leitura</h3>
              <p className="text-xs text-[var(--color-text-muted)] tabular-nums">
                {periodTotalMinutes > 0
                  ? `${formatMinutesLabel(periodTotalMinutes)} no período`
                  : totalMinutes > 0
                    ? `${formatMinutesLabel(totalMinutes)} acumulados`
                    : 'Sem registros no período'}
                {activeBucket
                  ? ` · ${activeBucket.fullLabel}: ${formatMinutesLabel(activeBucket.minutes)}`
                  : ''}
              </p>
            </div>
          </div>

          <div
            role="group"
            aria-label="Período do gráfico de tempo de leitura"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--color-background)] border border-[var(--color-border)] w-fit shrink-0"
          >
            {(
              [
                { key: '7D', label: '7 dias' },
                { key: '30D', label: '30 dias' },
                { key: '6M', label: '6 meses' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                aria-pressed={range === opt.key}
                onClick={() => {
                  setRange(opt.key);
                  setHoveredBarKey(null);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                  range === opt.key
                    ? 'bg-[var(--color-primary)] text-white font-semibold'
                    : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {!hasReadingBars ? (
          <div className="h-48 rounded-xl border border-dashed border-[var(--color-border)] bg-[var(--color-background)]/40 flex flex-col items-center justify-center text-center px-6 gap-1.5">
            <BarChart3 size={24} className="text-[var(--color-text-muted)]/60" />
            <p className="text-xs font-medium text-[var(--color-text)]">
              Ainda não há tempo de leitura neste período
            </p>
            <p className="text-[11px] text-[var(--color-text-muted)] max-w-xs">
              Assim que você ler capítulos no leitor NANQUIM, suas barras diárias e mensais aparecerão aqui.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="relative h-48 flex items-stretch gap-3 pt-4">
              {/* Y-axis labels */}
              <div className="flex flex-col justify-between text-[10px] font-mono tabular-nums text-[var(--color-text-muted)] pr-1 shrink-0 text-right w-10 pb-5">
                {yTicks.map((tick) => (
                  <span key={tick}>{tick >= 60 ? `${(tick / 60).toFixed(tick % 60 === 0 ? 0 : 1)}h` : `${tick}m`}</span>
                ))}
              </div>

              {/* Grid + Bars */}
              <div className="relative flex-1 flex flex-col justify-end">
                <div className="absolute inset-x-0 top-0 bottom-5 flex flex-col justify-between pointer-events-none">
                  {yTicks.map((tick) => (
                    <div
                      key={tick}
                      className="w-full border-b border-[var(--color-border)]"
                    />
                  ))}
                </div>

                <div
                  className={`relative z-10 flex-1 flex items-end ${
                    range === '30D' ? 'gap-[3px]' : 'gap-2.5'
                  }`}
                >
                  {buckets.map((bucket) => {
                    const heightPct =
                      bucket.minutes > 0
                        ? Math.max(6, Math.round((bucket.minutes / maxMinutes) * 100))
                        : 0;
                    const isHovered = hoveredBarKey === bucket.key;

                    return (
                      <button
                        key={bucket.key}
                        type="button"
                        onMouseEnter={() => setHoveredBarKey(bucket.key)}
                        onMouseLeave={() => setHoveredBarKey(null)}
                        onFocus={() => setHoveredBarKey(bucket.key)}
                        onBlur={() => setHoveredBarKey(null)}
                        aria-label={`${bucket.fullLabel}: ${formatMinutesLabel(bucket.minutes)}, ${bucket.chapters} capítulo(s)`}
                        className="group relative flex-1 h-full pb-5 flex flex-col justify-end items-center focus:outline-none cursor-pointer"
                      >
                        {isHovered && (
                          <div className="hidden sm:block absolute bottom-full mb-2 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-2.5 py-1.5 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] text-left whitespace-nowrap shadow-xl">
                            <p className="text-[10px] font-semibold text-white">
                              {bucket.fullLabel}
                            </p>
                            <p className="text-[10px] font-mono tabular-nums text-[var(--color-primary)]">
                              {formatMinutesLabel(bucket.minutes)}
                              {bucket.chapters > 0 ? ` · ${bucket.chapters} cap.` : ''}
                            </p>
                          </div>
                        )}
                        <div className="w-full h-full flex items-end justify-center">
                          <div
                            className={`w-full rounded-t-md transition-all duration-200 motion-reduce:transition-none ${
                              bucket.minutes === 0
                                ? 'h-[2px] bg-[var(--color-border)]'
                                : isHovered
                                  ? 'bg-[var(--color-primary)] shadow-[0_0_12px_rgba(241,45,112,0.45)]'
                                  : bucket.trackedMinutes > 0
                                    ? 'bg-gradient-to-t from-[var(--color-manhwa)] to-[var(--color-primary)]'
                                    : 'bg-[var(--color-manhwa)]/75 hover:bg-[var(--color-primary)]'
                            }`}
                            style={bucket.minutes > 0 ? { height: `${heightPct}%` } : undefined}
                          />
                        </div>
                        <span className="absolute bottom-0 left-1/2 -translate-x-1/2 text-[10px] font-mono text-[var(--color-text-muted)] whitespace-nowrap leading-none">
                          {bucket.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--color-border)] text-[11px] text-[var(--color-text-muted)]">
              <span>
                {hasAnyTracked && hasAnyEstimate
                  ? 'Combina tempo cronometrado no leitor e estimativas do progresso.'
                  : hasAnyTracked
                    ? 'Baseado no tempo cronometrado no leitor.'
                    : 'Estimativa baseada no progresso dos capítulos lidos.'}
              </span>
              <span className="font-mono tabular-nums text-[var(--color-text)]">
                Máx.: {formatMinutesLabel(Math.max(...buckets.map((b) => b.minutes)))}
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Chart 2: Favorite Genres */}
      <section className="lg:col-span-5 rounded-2xl p-5 bg-[var(--color-surface)] border border-[var(--color-border)] flex flex-col justify-between gap-4">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[var(--color-manhwa)]/20 text-[#C4A5FF] flex items-center justify-center shrink-0">
            <PieChart size={18} />
          </div>
          <div>
            <h3 className="font-display font-bold text-base">Gêneros Favoritos</h3>
            <p className="text-xs text-[var(--color-text-muted)]">
              {genreSource === 'READING'
                ? 'Distribuição ponderada pelas suas leituras'
                : genreSource === 'FAVORITES'
                  ? 'Distribuição baseada nas suas obras favoritas'
                  : 'Sem gêneros registrados ainda'}
            </p>
          </div>
        </div>

        {genreSlices.length === 0 ? (
          <div className="h-48 rounded-xl border border-dashed border-[var(--color-border)] bg-[var(--color-background)]/40 flex flex-col items-center justify-center text-center px-6 gap-1.5">
            <PieChart size={24} className="text-[var(--color-text-muted)]/60" />
            <p className="text-xs font-medium text-[var(--color-text)]">
              Seu mapa de gêneros está vazio
            </p>
            <p className="text-[11px] text-[var(--color-text-muted)] max-w-xs">
              Leia ou favorite obras do catálogo para visualizar quais gêneros dominam seu perfil.
            </p>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-5">
            {/* Donut SVG */}
            <div className="relative shrink-0" style={{ width: donutSize, height: donutSize }}>
              <svg
                width={donutSize}
                height={donutSize}
                viewBox={`0 0 ${donutSize} ${donutSize}`}
                className="-rotate-90"
                role="img"
                aria-label="Gráfico de distribuição de gêneros favoritos"
              >
                <circle
                  cx={donutSize / 2}
                  cy={donutSize / 2}
                  r={radius}
                  fill="none"
                  stroke="rgba(255,255,255,0.06)"
                  strokeWidth={strokeWidth}
                />
                {donutSegments.map((seg) => {
                  const isActive = highlightedGenre?.genre === seg.genre;
                  return (
                    <circle
                      key={seg.genre}
                      cx={donutSize / 2}
                      cy={donutSize / 2}
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={isActive ? strokeWidth + 3 : strokeWidth}
                      strokeDasharray={seg.dashArray}
                      strokeDashoffset={seg.dashOffset}
                      className="transition-all duration-200 motion-reduce:transition-none cursor-pointer"
                      style={{ opacity: activeGenre && !isActive ? 0.35 : 1 }}
                      onMouseEnter={() => setActiveGenre(seg.genre)}
                      onMouseLeave={() => setActiveGenre(null)}
                      onClick={() =>
                        setActiveGenre((prev) => (prev === seg.genre ? null : seg.genre))
                      }
                    />
                  );
                })}
              </svg>
              {highlightedGenre && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                  <span className="font-mono text-xl font-bold tabular-nums leading-tight text-[var(--color-text)]">
                    {highlightedGenre.percentage}%
                  </span>
                  <span className="text-[11px] font-medium text-[var(--color-text-muted)] truncate max-w-full">
                    {highlightedGenre.genre}
                  </span>
                </div>
              )}
            </div>

            {/* Ranked Legend Bars */}
            <div className="flex-1 w-full space-y-2.5 min-w-0">
              {genreSlices.map((slice) => {
                const isActive = highlightedGenre?.genre === slice.genre;
                return (
                  <button
                    key={slice.genre}
                    type="button"
                    onMouseEnter={() => setActiveGenre(slice.genre)}
                    onMouseLeave={() => setActiveGenre(null)}
                    onFocus={() => setActiveGenre(slice.genre)}
                    onBlur={() => setActiveGenre(null)}
                    onClick={() =>
                      setActiveGenre((prev) => (prev === slice.genre ? null : slice.genre))
                    }
                    className={`w-full text-left space-y-1 transition-opacity cursor-pointer ${
                      activeGenre && !isActive ? 'opacity-50' : 'opacity-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: slice.color }}
                        />
                        <span className="truncate font-medium text-[var(--color-text)]">
                          {slice.genre}
                        </span>
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-[var(--color-text-muted)] shrink-0">
                        {slice.percentage}% · {slice.seriesCount}{' '}
                        {slice.seriesCount === 1 ? 'obra' : 'obras'}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--color-surface-hover)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300 motion-reduce:transition-none"
                        style={{
                          width: `${Math.max(4, slice.percentage)}%`,
                          backgroundColor: slice.color,
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
