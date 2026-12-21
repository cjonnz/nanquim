import React from 'react';
import { cn } from '@/lib/utils';

interface YomiBadgeProps {
  children: React.ReactNode;
  variant?: 'brand' | 'gold' | 'neutral' | 'success' | 'warning' | 'danger' | 'purple';
  size?: 'xs' | 'sm';
  className?: string;
}

const VARIANT_CLASSES: Record<NonNullable<YomiBadgeProps['variant']>, string> = {
  brand: 'bg-[var(--color-primary)]/12 text-[#FF6B9E] border-[var(--color-primary)]/35',
  gold: 'bg-[var(--color-gold)]/12 text-[var(--color-gold)] border-[var(--color-gold)]/35',
  purple: 'bg-[var(--color-manhwa)]/20 text-[#D4B5FF] border-[var(--color-manhwa)]/40',
  neutral: 'bg-[var(--color-surface-soft)] text-[var(--color-text-muted)] border-[var(--color-border)]',
  success: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/35',
  warning: 'bg-amber-500/12 text-amber-300 border-amber-500/35',
  danger: 'bg-rose-500/12 text-rose-300 border-rose-500/35',
};

export const YomiBadge: React.FC<YomiBadgeProps> = ({
  children,
  variant = 'neutral',
  size = 'xs',
  className,
}) => {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border font-mono font-semibold tracking-wide',
        size === 'xs' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs',
        VARIANT_CLASSES[variant],
        className,
      )}
    >
      {children}
    </span>
  );
};
