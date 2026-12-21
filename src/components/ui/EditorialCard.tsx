import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { BookOpen, Star } from 'lucide-react';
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

const STATUS_SHORT: Record<string, string> = {
  FINALIZADO: '完結',
  HIATO: '休',
  EM_LANCAMENTO: '',
};

export const EditorialCard: React.FC<EditorialCardProps> = ({
  series,
  onSelect,
  index = 0,
  rank,
}) => {
  const prefersReduced = useReducedMotion();
  const { user, isVisitor } = useAuth();
  const cardRef = useRef<HTMLElement>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, hovered: false });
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

  const isHolo = (series.rating_avg || 0) >= 4.5;
  const jpMark = STATUS_SHORT[series.status] || '';
  const formatMeta = useMemo(() => getFormatMeta(resolveSeriesFormat(series)), [series]);

  const yearLabel = useMemo(() => {
    const src = series.created_at || series.updated_at;
    if (!src) return null;
    const y = new Date(src).getFullYear();
    return Number.isFinite(y) && y >= 1900 && y <= 2100 ? y : null;
  }, [series.created_at, series.updated_at]);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (prefersReduced || e.pointerType !== 'mouse' || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - py) * 7,
      ry: (px - 0.5) * 9,
      gx: Math.round(px * 100),
      gy: Math.round(py * 100),
      hovered: true,
    });
  };

  const handlePointerLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, hovered: false });
  };

  return (
    <motion.article
      ref={cardRef}
      initial={prefersReduced ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.42,
        delay: Math.min(index * 0.045, 0.36),
        ease: [0.16, 1, 0.3, 1],
      }}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={() => onSelect(series.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(series.id);
        }
      }}
      style={{
        transform: tilt.hovered
          ? `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateY(-3px)`
          : undefined,
        transition: tilt.hovered
          ? 'transform 90ms ease-out'
          : 'transform 340ms cubic-bezier(0.16, 1, 0.3, 1)',
      }}
      className="group cursor-pointer flex flex-col gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] rounded-xl"
    >
      {/* Cover Frame with tactile book-spine depth, format seal & optional spotlight */}
      <div className="relative aspect-[3/4] rounded-[14px] overflow-hidden nanquim-book-frame bg-[var(--color-surface)] border border-[var(--color-border)] group-hover:border-[var(--color-primary)]/55 shadow-[4px_0_0_-2px_rgba(242,239,233,0.06),0_14px_30px_-18px_rgba(0,0,0,0.45)] group-hover:shadow-[6px_0_0_-2px_rgba(242,239,233,0.16),0_20px_36px_-18px_rgba(0,0,0,0.65)] dark:shadow-[4px_0_0_-2px_rgba(242,239,233,0.05),0_14px_30px_-18px_rgba(0,0,0,0.85)] transition-all duration-200">
        <EditorialCover
          title={series.title}
          author={series.author}
          genre={series.genres?.[0]}
          coverUrl={series.cover_url}
          volumeLabel={yearLabel ? `${formatMeta.shortLabel} · ${yearLabel}` : formatMeta.shortLabel}
          imgClassName="group-hover:scale-[1.045] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
        />

        {/* Pointer-tracking soft sheen */}
        {tilt.hovered && !prefersReduced && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-70"
            style={{
              background: `radial-gradient(220px circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.16), transparent 65%)`,
            }}
          />
        )}

        {/* Holographic sweep on top-rated editions */}
        {isHolo && (
          <div
            aria-hidden="true"
            className="animate-holo-sweep pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/25 to-transparent opacity-0"
          />
        )}

        {/* Minimal rank number for featured rows */}
        {typeof rank === 'number' && (
          <span className="absolute top-2.5 left-2.5 font-display italic text-2xl font-semibold leading-none text-[#F2EFE9] drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
            {String(rank).padStart(2, '0')}
          </span>
        )}

        {/* Status kanji stamp (clean, restrained) */}
        {jpMark && (
          <span
            title={series.status === 'FINALIZADO' ? 'Obra concluída' : 'Em hiato'}
            className="absolute top-2.5 right-2.5 bg-[#101114]/84 backdrop-blur-sm border border-[#D9A441]/55 text-[#F0C975] font-jp text-[10px] font-semibold px-1.5 py-0.5 rounded-[4px]"
          >
            {jpMark}
          </span>
        )}

        {/* Discreet format seal (Mangá / HQ / Manhwa) */}
        <span
          className={`absolute bottom-3 left-2.5 z-[2] px-1.5 py-0.5 rounded-[5px] border backdrop-blur-sm font-mono text-[9px] font-semibold tracking-[0.1em] transition-opacity duration-200 group-hover:opacity-0 ${formatMeta.badgeClass}`}
        >
          {formatMeta.shortLabel}
        </span>

        {/* Subtle reading progress bar when reader has progress */}
        {resumeInfo && (
          <>
            <span className="absolute bottom-3 right-2.5 z-[2] inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[5px] bg-[#101114]/88 border border-[#E53935]/55 text-[#FF8A80] font-mono text-[9px] font-semibold tabular-nums backdrop-blur-sm transition-opacity duration-200 group-hover:opacity-0">
              {resumeInfo.overallPercent}%
            </span>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[3] h-[3px] bg-black/55">
              <div
                className="h-full w-full origin-left bg-gradient-to-r from-[#E53935] to-[#D9A441] transition-transform duration-300"
                style={{ transform: `scaleX(${Math.max(0.06, resumeInfo.overallPercent / 100)})` }}
              />
            </div>
          </>
        )}

        {/* Subtle synopsis peek + Continuar Lendo scrim on hover */}
        {(series.synopsis || resumeInfo) && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] p-3 pt-10 bg-gradient-to-t from-[#101114]/96 via-[#101114]/84 to-transparent opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200 space-y-1.5">
            {resumeInfo && (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold uppercase tracking-[0.08em] text-[#FF8A80]">
                <BookOpen size={11} />
                {resumeInfo.overallPercent >= 100 ? 'Rever obra' : 'Continuar leitura'}
              </span>
            )}
            {series.synopsis && (
              <p className="text-[11px] leading-snug text-[#F2EFE9]/92 line-clamp-2">
                {series.synopsis}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Unboxed editorial metadata */}
      <div className="px-0.5 space-y-1">
        <h3 className="font-display text-[17px] leading-tight font-semibold text-[var(--color-text)] line-clamp-1 group-hover:text-[var(--color-primary)] transition-colors">
          {series.title}
        </h3>
        <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--color-text-muted)]">
          <span className="truncate">
            {series.genres?.[0] || series.author}
          </span>
          <span className="inline-flex items-center gap-2 font-mono tabular-nums shrink-0 text-[10.5px]">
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
