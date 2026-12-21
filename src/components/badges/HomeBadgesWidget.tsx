import React from 'react';
import { Award, ArrowRight } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useBadges } from '../../hooks/useBadges';

interface HomeBadgesWidgetProps {
  onOpenProfile?: () => void;
  onOpenAuthModal?: () => void;
}

export const HomeBadgesWidget: React.FC<HomeBadgesWidgetProps> = ({
  onOpenProfile,
  onOpenAuthModal,
}) => {
  const { user, isVisitor } = useAuth();
  const { badges } = useBadges(isVisitor ? undefined : user?.uid);
  const unlocked = badges.filter((b) => b.progress.unlocked).length;
  const total = badges.length || 25;
  const pct = total > 0 ? Math.min(100, Math.round((unlocked / total) * 100)) : 0;

  return (
    <section className="relative overflow-hidden rounded-2xl border border-[var(--color-border)] bg-gradient-to-r from-[var(--color-surface)] via-[#1C1028] to-[#24132C] p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-12 w-48 h-48 rounded-full bg-[var(--color-gold)]/[0.08] blur-3xl"
      />
      <div className="relative z-10 flex items-start sm:items-center gap-4">
        <div className="w-12 h-12 rounded-xl border border-[var(--color-gold)]/30 bg-[var(--color-gold)]/10 text-[var(--color-gold)] flex items-center justify-center shrink-0">
          <Award size={22} />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <h3 className="font-display text-xl font-semibold text-[var(--color-text)]">
              Marcas &amp; Conquistas NANQUIM
            </h3>
            <span className="font-jp text-[11px] text-[var(--color-gold)]/75">印</span>
          </div>
          <p className="text-xs sm:text-sm text-[var(--color-text-muted)] tabular-nums">
            {isVisitor
              ? `Entre com Google para colecionar ${total} marcas de leitura, tempo e gêneros.`
              : `${unlocked} de ${total} conquistas desbloqueadas na sua jornada.`}
          </p>
          {!isVisitor && (
            <div className="flex items-center gap-3 pt-1">
              <div className="h-1 w-40 bg-[var(--color-border)] rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[var(--color-primary)] to-[var(--color-gold)] transition-all duration-500"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="font-mono text-[10.5px] text-[var(--color-gold)]">{pct}%</span>
            </div>
          )}
        </div>
      </div>

      {isVisitor ? (
        <button
          type="button"
          onClick={onOpenAuthModal}
          className="relative z-10 btn-yomi-primary px-5 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0 whitespace-nowrap"
        >
          <span>Entrar com Google</span>
          <ArrowRight size={14} />
        </button>
      ) : (
        <button
          type="button"
          onClick={onOpenProfile}
          className="relative z-10 btn-yomi-ghost px-5 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0 whitespace-nowrap"
        >
          <span>Ver Perfil</span>
          <ArrowRight size={14} />
        </button>
      )}
    </section>
  );
};
