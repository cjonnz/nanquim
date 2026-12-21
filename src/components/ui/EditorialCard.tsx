import React, { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Star } from 'lucide-react';
import { Series } from '../../types';
import { yomiStorage } from '../../services/storage';
import { useAuth } from '../../hooks/useAuth';
import { getFormatMeta, resolveSeriesFormat } from '../../utils/seriesFormat';
import { EditorialCover } from './EditorialCover';

interface EditorialCardProps {
  series: Series;
  onSelect: (seriesId: string) => void;
  index?: number;
  rank?: number;
}

export const EditorialCard: React.FC<EditorialCardProps> = ({
  series,
  onSelect,
  index = 0,
}) => {
  const prefersReduced = useReducedMotion();
  const { user, isVisitor } = useAuth();
  const [progressTick, setProgressTick] = useState(0);

  useEffect(() => {
    if (isVisitor) return;
    return yomiStorage.subscribe(() => setProgressTick((t) => t + 1));
  }, [isVisitor]);

  const resumeInfo = useMemo(() => {
    if (isVisitor || !user?.uid) return null;
    void progressTick;
    const info = yomiStorage.getSeriesResumeInfo(series.id, series.chapters_count || 0, user.uid);
    return info.hasAnyProgress ? info : null;
  }, [isVisitor, user?.uid, series.id, series.chapters_count, progressTick]);

  const formatMeta = useMemo(() => getFormatMeta(resolveSeriesFormat(series)), [series]);

  return (
    <motion.article
      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.32,
        delay: Math.min(index * 0.03, 0.24),
        ease: [0.16, 1, 0.3, 1],
      }}
      onClick={() => onSelect(series.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(series.id);
        }
      }}
      className="group cursor-pointer flex flex-col gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] rounded-lg"
    >
      {/* Clean Book Cover — no 3D tilt, pointer sheen, holo sweep or badge clutter */}
      <div className="relative aspect-[3/4] rounded-lg overflow-hidden nanquim-book-frame bg-[var(--color-surface)] border border-[var(--color-border)] group-hover:border-[var(--color-border-strong)] transition-colors duration-200">
        <EditorialCover
          title={series.title}
          author={series.author}
          genre={series.genres?.[0]}
          coverUrl={series.cover_url}
          volumeLabel={formatMeta.shortLabel}
          imgClassName="group-hover:scale-[1.025] transition-transform duration-300 ease-out"
        />

        {resumeInfo && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[3] h-[3px] bg-black/45">
            <div
              className="h-full w-full origin-left bg-[var(--color-primary)] transition-transform duration-300"
              style={{ transform: `scaleX(${Math.max(0.05, resumeInfo.overallPercent / 100)})` }}
            />
          </div>
        )}
      </div>

      {/* Restrained unboxed editorial metadata */}
      <div className="space-y-0.5">
        <h3 className="font-display text-[17px] leading-tight font-semibold text-[var(--color-text)] line-clamp-1 group-hover:text-[var(--color-primary)] transition-colors">
          {series.title}
        </h3>
        <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[var(--color-text-muted)]">
          <span className="truncate">{formatMeta.shortLabel}</span>
          <span className="inline-flex items-center gap-1.5 tabular-nums shrink-0 text-[10.5px]">
            <span className="inline-flex items-center gap-0.5 text-[var(--color-gold)]">
              <Star size={10} className="fill-current" />
              {series.rating_avg ? series.rating_avg.toFixed(1) : '—'}
            </span>
            <span aria-hidden="true" className="opacity-40">·</span>
            <span>{series.chapters_count || 0}c</span>
          </span>
        </div>
      </div>
    </motion.article>
  );
};
