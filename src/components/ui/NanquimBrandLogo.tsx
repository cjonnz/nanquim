import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

interface NanquimBrandLogoProps {
  compact?: boolean;
  className?: string;
}

/**
 * Interactive G-Pen nib + NANQUIM wordmark with a crisp ink-draw underline hover.
 * Automatically respects Light (Papel Washi) and Dark (Nanquim) themes via CSS variables.
 */
export const NanquimBrandLogo: React.FC<NanquimBrandLogoProps> = ({
  compact = false,
  className = '',
}) => {
  const prefersReduced = useReducedMotion();

  return (
    <span className={`group/brand inline-flex items-center gap-2.5 select-none ${className}`}>
      {/* Downward G-Pen calligraphy nib emblem */}
      <svg
        viewBox="0 0 56 56"
        fill="none"
        aria-hidden="true"
        className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-[11px] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/brand:scale-[1.03]"
      >
        <rect
          width="56"
          height="56"
          rx="13"
          className="fill-[#171614] dark:fill-[#181A20]"
        />
        <rect
          x="0.75"
          y="0.75"
          width="54.5"
          height="54.5"
          rx="12.25"
          stroke="#F2EFE9"
          strokeOpacity="0.14"
          strokeWidth="1.2"
        />
        {/* Antique gold ferrule */}
        <rect x="20" y="8.5" width="16" height="3.5" rx="1.2" fill="#D9A441" />
        {/* Architectural G-Pen nib body */}
        <path
          d="M28 42.5L16.5 24.5L21 13.5H35L39.5 24.5L28 42.5Z"
          fill="#F2EFE9"
        />
        {/* Subtle wing facet shading */}
        <path d="M16.5 24.5L21.5 22.5L23.2 13.5H21L16.5 24.5Z" fill="#DFDBD2" />
        <path d="M39.5 24.5L34.5 22.5L32.8 13.5H35L39.5 24.5Z" fill="#DFDBD2" />
        {/* Ink slit & breather hole */}
        <path
          d="M28 42.5V25.5"
          className="stroke-[#171614] dark:stroke-[#181A20]"
          strokeWidth="1.9"
          strokeLinecap="square"
        />
        <circle cx="28" cy="24" r="3" className="fill-[#171614] dark:fill-[#181A20]" />
        <circle cx="28" cy="24" r="1.4" fill="#E53935" />
        {/* Vermilion-lacquer ink drop — gently settles on hover */}
        <motion.path
          d="M28 44C28 44 31 46.8 31 48.7C31 50.4 29.7 51.6 28 51.6C26.3 51.6 25 50.4 25 48.7C25 46.8 28 44 28 44Z"
          fill="#E53935"
          initial={false}
          whileHover={prefersReduced ? undefined : { y: 1.5 }}
          className="origin-top transition-transform duration-200 group-hover/brand:translate-y-[1.2px]"
        />
      </svg>

      {!compact && (
        <span className="hidden md:flex flex-col leading-none">
          <span className="flex items-center gap-2">
            <span className="font-display text-[25px] font-bold tracking-[0.16em] text-[var(--color-text)] leading-none">
              NANQUIM
            </span>
            <span className="yomi-hanko w-[19px] h-[19px] text-[10.5px] font-semibold -mt-[1px] transition-transform duration-200 group-hover/brand:-rotate-6">
              墨
            </span>
          </span>
          {/* Tapered lacquer-to-gold ink line that sweeps subtly on hover */}
          <span className="relative mt-[3px] h-[2px] w-full overflow-hidden rounded-full bg-[var(--color-border)]">
            <span
              className="absolute inset-0 origin-left bg-gradient-to-r from-[var(--color-primary)] via-[var(--color-primary)]/80 to-[var(--color-gold)] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] scale-x-[0.86] group-hover/brand:scale-x-100"
            />
          </span>
        </span>
      )}
    </span>
  );
};
