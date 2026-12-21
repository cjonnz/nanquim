import React from 'react';
import { X, Award, Lock } from 'lucide-react';
import { Badge, UserBadgeProgress } from '../../data/badges';

interface BadgeDetailModalProps {
  badge: Badge | null;
  progress: UserBadgeProgress | null;
  onClose: () => void;
}

export const BadgeDetailModal: React.FC<BadgeDetailModalProps> = ({
  badge,
  progress,
  onClose,
}) => {
  if (!badge || !progress) return null;

  const pct = Math.min(100, Math.round((progress.current / badge.target) * 100));
  const unlockedDate = progress.unlockedAt
    ? new Date(progress.unlockedAt).toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      })
    : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-6 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-12 h-12 rounded-xl flex items-center justify-center ${
                progress.unlocked
                  ? 'bg-[var(--color-primary)]/20 text-[var(--color-primary)]'
                  : 'bg-[var(--color-surface-soft)] text-[var(--color-text-muted)]'
              }`}
            >
              {progress.unlocked ? <Award size={24} /> : <Lock size={22} />}
            </div>
            <div>
              <h3 className="font-display text-xl font-semibold text-[var(--color-text)]">
                {badge.title}
              </h3>
              <p className="text-xs text-[var(--color-text-muted)]">
                {badge.category} · {badge.rarity}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes da conquista"
            className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <p className="text-sm text-[var(--color-text-muted)] leading-relaxed">
          {badge.description}
        </p>

        <div className="space-y-2 p-3.5 rounded-xl bg-[var(--color-background)] border border-[var(--color-border)] text-xs">
          <div className="flex items-center justify-between">
            <span>{progress.unlocked ? 'Conquistada no NANQUIM' : 'Em andamento no NANQUIM'}</span>
            <span className="font-semibold tabular-nums text-[var(--color-primary)]">
              {progress.current}/{badge.target}
              {badge.unit ? ` ${badge.unit}` : ''}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-[var(--color-border)] overflow-hidden">
            <div
              className={`h-full rounded-full ${
                progress.unlocked ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-manhwa)]'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
          {unlockedDate && (
            <p className="text-[11px] text-[var(--color-text-muted)]">
              Desbloqueada em {unlockedDate}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
