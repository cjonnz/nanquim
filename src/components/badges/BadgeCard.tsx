import React from 'react';
import {
  Award,
  BookMarked,
  BookOpen,
  Bookmark,
  Clock,
  Compass,
  Crown,
  Download,
  Flame,
  FolderHeart,
  Globe,
  Heart,
  Hourglass,
  Layers,
  Lock,
  MessageSquare,
  Moon,
  Pin,
  Shield,
  Sparkles,
  Star,
  StickyNote,
  Timer,
  Users,
  Zap,
} from 'lucide-react';
import { Badge, UserBadgeProgress } from '../../data/badges';

interface BadgeCardProps {
  badge: Badge;
  progress: UserBadgeProgress;
  onTogglePin?: (badgeId: string) => void;
  canPin?: boolean;
  onClick?: () => void;
}

const RARITY_COLOR: Record<Badge['rarity'], string> = {
  COMUM: 'text-[var(--color-text-muted)]',
  RARO: 'text-sky-300',
  ÉPICO: 'text-[#C4A5FF]',
  LENDÁRIO: 'text-amber-300',
};

const ICON_MAP: Record<string, React.ComponentType<{ size?: number }>> = {
  BookOpen,
  Zap,
  Flame,
  Crown,
  Timer,
  Hourglass,
  Moon,
  Clock,
  BookMarked,
  Compass,
  Layers,
  Globe,
  StickyNote,
  Bookmark,
  FolderHeart,
  Star,
  MessageSquare,
  Users,
  Shield,
  Download,
  Heart,
  Sparkles,
  Award,
};

export const BadgeCard: React.FC<BadgeCardProps> = ({
  badge,
  progress,
  onTogglePin,
  canPin,
  onClick,
}) => {
  const pct = Math.min(100, Math.round((progress.current / badge.target) * 100));
  const IconComp = ICON_MAP[badge.icon] || Award;

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`p-4 rounded-2xl border transition-colors flex flex-col justify-between gap-3 ${
        progress.unlocked
          ? 'bg-[var(--color-surface)] border-[var(--color-primary)]/45'
          : 'bg-[var(--color-background)]/80 border-[var(--color-border)] opacity-85'
      } ${onClick ? 'cursor-pointer hover:border-[var(--color-primary)]' : ''}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              progress.unlocked
                ? 'bg-[var(--color-primary)]/20 text-[var(--color-primary)]'
                : 'bg-[var(--color-surface-soft)] text-[var(--color-text-muted)]'
            }`}
          >
            {progress.unlocked ? <IconComp size={20} /> : <Lock size={17} />}
          </div>
          <div className="min-w-0">
            <h4 className="text-sm font-semibold truncate text-[var(--color-text)]">{badge.title}</h4>
            <p className="text-[11px] mt-0.5 flex items-center gap-1.5">
              <span className={RARITY_COLOR[badge.rarity]}>{badge.rarity}</span>
              <span aria-hidden="true" className="text-[var(--color-text-muted)]">·</span>
              <span className="text-[var(--color-text-muted)]">{badge.category}</span>
            </p>
          </div>
        </div>

        {canPin && onTogglePin && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePin(badge.id);
            }}
            title={progress.isPinned ? 'Desafixar marca' : 'Fixar marca no perfil'}
            className={`p-1.5 rounded-lg border transition-colors cursor-pointer shrink-0 ${
              progress.isPinned
                ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            <Pin size={14} />
          </button>
        )}
      </div>

      <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
        {badge.description}
      </p>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] tabular-nums text-[var(--color-text-muted)]">
          <span>{progress.unlocked ? 'Desbloqueada' : 'Progresso'}</span>
          <span className={progress.unlocked ? 'text-[var(--color-text)] font-semibold' : undefined}>
            {progress.current}/{badge.target}
            {badge.unit ? ` ${badge.unit}` : ''}
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-[var(--color-border)] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 motion-reduce:transition-none ${
              progress.unlocked ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-manhwa)]'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    </div>
  );
};
