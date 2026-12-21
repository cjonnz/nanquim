import React, { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';

interface EditorialCoverProps {
  title: string;
  author?: string;
  genre?: string;
  coverUrl?: string | null;
  volumeLabel?: string;
  compact?: boolean;
  className?: string;
  imgClassName?: string;
}

const COVER_PALETTES = [
  'from-[#181A20] via-[#121418] to-[#2B1717]',
  'from-[#14171D] via-[#101216] to-[#262018]',
  'from-[#1A1617] via-[#121012] to-[#301918]',
  'from-[#15161D] via-[#101116] to-[#1F1C2A]',
];

function getGenreKanji(genre?: string): string {
  const g = (genre || '').toLowerCase();
  if (g.includes('ação') || g.includes('acao') || g.includes('action')) return '戦';
  if (g.includes('fantas')) return '幻';
  if (g.includes('romance') || g.includes('drama')) return '恋';
  if (g.includes('terror') || g.includes('horror') || g.includes('mister') || g.includes('mistér')) return '闇';
  if (g.includes('sci') || g.includes('ficção') || g.includes('ficcao') || g.includes('cyber')) return '星';
  if (g.includes('samurai') || g.includes('histór') || g.includes('histor') || g.includes('marcial')) return '刀';
  if (g.includes('aventur')) return '旅';
  if (g.includes('seinen') || g.includes('psicol')) return '影';
  if (g.includes('coméd') || g.includes('comed') || g.includes('slice')) return '日';
  if (g.includes('sobrenat') || g.includes('magi')) return '妖';
  if (g.includes('hq') || g.includes('comic') || g.includes('quadrinho')) return '画';
  if (g.includes('manhwa') || g.includes('webtoon')) return '韓';
  return '墨';
}

function hashTitle(value: string): number {
  let h = 0;
  for (let i = 0; i < value.length; i += 1) {
    h = (h * 31 + value.charCodeAt(i)) % 997;
  }
  return Math.abs(h);
}

/**
 * Resilient editorial cover for mangás, HQs, and manhwas: renders real cover image
 * with safe referrer policy and falls back to a bespoke typographic edition cover.
 */
export const EditorialCover: React.FC<EditorialCoverProps> = ({
  title,
  author,
  genre,
  coverUrl,
  volumeLabel,
  compact = false,
  className,
  imgClassName,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const palette = useMemo(
    () => COVER_PALETTES[hashTitle(title || 'NANQUIM') % COVER_PALETTES.length],
    [title],
  );
  const kanji = useMemo(() => getGenreKanji(genre), [genre]);

  const showImage = Boolean(coverUrl) && !imgFailed;

  if (showImage) {
    return (
      <img
        src={coverUrl as string}
        alt={title}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setImgFailed(true)}
        className={cn('w-full h-full object-cover', imgClassName, className)}
      />
    );
  }

  if (compact) {
    return (
      <div
        className={cn(
          'relative w-full h-full bg-gradient-to-br overflow-hidden flex items-center justify-center border border-[#F2EFE9]/10',
          palette,
          className,
        )}
      >
        <div aria-hidden="true" className="absolute inset-0 yomi-seigaiha opacity-70" />
        <span className="relative font-jp text-lg font-semibold text-[#E53935]/90 select-none">
          {kanji}
        </span>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'relative w-full h-full bg-gradient-to-br overflow-hidden flex flex-col justify-between p-3.5 text-left',
        palette,
        className,
      )}
    >
      <div aria-hidden="true" className="absolute inset-0 yomi-seigaiha opacity-80" />
      <div
        aria-hidden="true"
        className="absolute inset-2 border border-[#F2EFE9]/14 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute -bottom-6 -right-4 font-jp text-[96px] leading-none text-[#E53935]/[0.10] select-none pointer-events-none"
      >
        {kanji}
      </div>

      <div className="relative z-10 flex items-start justify-between gap-2">
        <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-[#CFCBC2]/85">
          {volumeLabel || 'NQM ED.'}
        </span>
        <span className="inline-flex items-center justify-center w-5 h-5 rounded-[3px] border-[1.5px] border-[#E53935] bg-[#E53935]/14 text-[#FF8A80] font-jp text-[10px] font-semibold shrink-0">
          {kanji}
        </span>
      </div>

      <div className="relative z-10 space-y-1.5 my-auto pt-4">
        <div className="h-[1px] w-7 bg-[#E53935]/85" />
        <h3 className="font-display text-lg sm:text-xl font-semibold leading-[1.08] text-[#F2EFE9] line-clamp-3">
          {title}
        </h3>
      </div>

      <div className="relative z-10 flex items-center justify-between gap-2 pt-2 border-t border-[#F2EFE9]/12">
        <span className="font-mono text-[10px] text-[#B7B3AA] truncate">
          {author || 'Acervo NANQUIM'}
        </span>
        <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-[#F0C975] shrink-0">
          {genre || 'NANQUIM'}
        </span>
      </div>
    </div>
  );
};
