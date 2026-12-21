import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Shield } from 'lucide-react';

interface EmptyCatalogArtProps {
  title?: string;
  description?: string;
  primaryLabel?: string;
  onPrimaryAction?: () => void;
  showAdminIcon?: boolean;
}

/**
 * Poetic editorial empty state featuring the NANQUIM (NQM) emblem.
 */
export const EmptyCatalogArt: React.FC<EmptyCatalogArtProps> = ({
  title = 'A biblioteca aguarda a primeira história',
  description = 'Novas obras e capítulos publicados pela equipe editorial aparecerão aqui em breve.',
  primaryLabel,
  onPrimaryAction,
  showAdminIcon = false,
}) => {
  const reduced = useReducedMotion();

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="relative overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-14 sm:py-16 text-center"
    >
      <div aria-hidden="true" className="absolute inset-0 yomi-seigaiha opacity-35 dark:opacity-50" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-8 -translate-x-1/2 w-56 h-56 rounded-full bg-[var(--color-primary-soft)] blur-3xl"
      />

      <div className="relative z-10 max-w-md mx-auto space-y-4">
        <div className="flex items-center justify-center gap-4">
          <span
            aria-hidden="true"
            className="h-[1px] w-10 bg-gradient-to-r from-transparent to-[var(--color-primary)]/60"
          />
          <img
            src="/assets/brand/symbol/nanquim-symbol.svg"
            alt="NANQUIM"
            className="w-14 h-14 rounded-2xl border border-[var(--color-border)] shadow-lg"
          />
          <span
            aria-hidden="true"
            className="h-[1px] w-10 bg-gradient-to-l from-transparent to-[var(--color-primary)]/60"
          />
        </div>

        <p className="font-mono text-[10.5px] uppercase tracking-[0.28em] text-[var(--color-gold)]">
          Tinta · Quadro · História
        </p>

        <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-text)] leading-tight">
          {title}
        </h3>

        <p className="text-xs sm:text-sm text-[var(--color-text-muted)] leading-relaxed">
          {description}
        </p>

        {primaryLabel && onPrimaryAction && (
          <div className="pt-2">
            <button
              type="button"
              onClick={onPrimaryAction}
              className="btn-yomi-primary px-6 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-[0.09em] inline-flex items-center gap-2 cursor-pointer"
            >
              {showAdminIcon && <Shield size={14} />}
              <span>{primaryLabel}</span>
              <ArrowRight size={14} />
            </button>
          </div>
        )}
      </div>
    </motion.div>
  );
};
