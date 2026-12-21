import React from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { UserRole } from '../../types';

export type AdminModuleId =
  | 'OVERVIEW'
  | 'CATALOG'
  | 'UPLOADS'
  | 'MODERATION'
  | 'USERS'
  | 'STAFF'
  | 'COMMUNITY'
  | 'SETTINGS'
  | 'AUDIT'
  | 'HEALTH';

export const ROLE_MATRIX: Array<{
  role: UserRole;
  label: string;
  description: string;
  permissions: string[];
}> = [
  {
    role: 'OWNER',
    label: 'Proprietário (OWNER)',
    description: 'Requer Custom Claim owner: true via Firebase Admin SDK e e-mail verificado.',
    permissions: [
      'Acesso total aos 10 módulos',
      'Gestão de equipe e convites',
      'Configurações críticas (manutenção/cadastros)',
      'Imutável e protegido contra suspensão',
    ],
  },
  {
    role: 'ADMIN',
    label: 'Administrador',
    description: 'Opera catálogo, usuários, moderação, auditoria e flags operacionais.',
    permissions: [
      'Gerenciar obras e capítulos',
      'Suspender/reativar leitores (exceto OWNER)',
      'Consultar logs de auditoria',
      'Não altera equipe nem configurações críticas',
    ],
  },
  {
    role: 'MODERATOR',
    label: 'Moderador',
    description: 'Cuida da segurança da comunidade, denúncias e comentários.',
    permissions: [
      'Fila de denúncias com justificativa',
      'Ocultar, restaurar ou remover comentários',
      'Triagem de sugestões da comunidade',
    ],
  },
  {
    role: 'EDITOR',
    label: 'Editor',
    description: 'Gerencia catálogo editorial, capas e processamento de capítulos em PDF.',
    permissions: [
      'Criar e editar obras',
      'Enviar capítulos via PDF.js',
      'Acompanhar histórico de uploads',
    ],
  },
  {
    role: 'READER',
    label: 'Leitor',
    description: 'Conta padrão sem acesso ao painel administrativo.',
    permissions: [
      'Leitura, biblioteca e notas privadas',
      'Comentários, avaliações e sugestões',
    ],
  },
];

export const AdminSectionHeader: React.FC<{
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, actions }) => (
  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-[var(--color-border-strong)]">
    <div>
      <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--color-text)]">
        {title}
      </h2>
      <p className="text-xs sm:text-sm text-[var(--color-text-muted)] mt-1">{subtitle}</p>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
  </div>
);

export const AdminKpi: React.FC<{
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'default' | 'accent' | 'purple' | 'warn';
  icon: React.ReactNode;
}> = ({ label, value, hint, tone = 'default', icon }) => {
  const toneClass =
    tone === 'accent'
      ? 'text-[var(--color-primary)]'
      : tone === 'purple'
        ? 'text-[#B37DF0]'
        : tone === 'warn'
          ? 'text-amber-300'
          : 'text-[var(--color-text)]';

  return (
    <div className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-4 space-y-2">
      <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)]">
        <span>{label}</span>
        <span className={toneClass}>{icon}</span>
      </div>
      <div className="font-mono text-2xl font-bold text-[var(--color-text)] tabular-nums">{value}</div>
      {hint && <p className="text-[11px] text-[var(--color-text-muted)] leading-snug">{hint}</p>}
    </div>
  );
};

export const StatusLabel: React.FC<{
  label: string;
  variant?: 'ok' | 'warn' | 'error' | 'muted' | 'accent';
}> = ({ label, variant = 'muted' }) => {
  const color =
    variant === 'ok'
      ? 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10'
      : variant === 'warn'
        ? 'text-amber-300 border-amber-500/30 bg-amber-500/10'
        : variant === 'error'
          ? 'text-rose-300 border-rose-500/30 bg-rose-500/10'
          : variant === 'accent'
            ? 'text-[#FF8EB3] border-[var(--color-primary)]/35 bg-[var(--color-primary)]/10'
            : 'text-[var(--color-text-muted)] border-[var(--color-border-strong)] bg-[var(--color-background)]';

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-mono font-semibold uppercase tracking-wide whitespace-nowrap ${color}`}
    >
      {label}
    </span>
  );
};

export const EmptyState: React.FC<{
  title: string;
  description: string;
  icon: React.ReactNode;
}> = ({ title, description, icon }) => (
  <div className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)]/70 p-8 text-center space-y-2">
    <div className="mx-auto w-10 h-10 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] flex items-center justify-center text-[var(--color-text-muted)]">
      {icon}
    </div>
    <p className="text-sm font-semibold text-[var(--color-text)]">{title}</p>
    <p className="text-xs text-[var(--color-text-muted)] max-w-md mx-auto">{description}</p>
  </div>
);

export const ConfirmModal: React.FC<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
  children?: React.ReactNode;
}> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirmar ação',
  destructive = false,
  busy = false,
  onCancel,
  onConfirm,
  children,
}) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-5 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle
              size={18}
              className={destructive ? 'text-rose-400 shrink-0' : 'text-amber-300 shrink-0'}
            />
            <h3 id="confirm-modal-title" className="font-display text-lg font-semibold text-[var(--color-text)]">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
            aria-label="Fechar"
          >
            <X size={16} />
          </button>
        </div>

        <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">{description}</p>
        {children}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="px-3.5 py-2 rounded-lg border border-[var(--color-border-strong)] text-xs font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-hover)] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onConfirm()}
            className={`px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-60 ${
              destructive
                ? 'bg-rose-600 hover:bg-rose-500'
                : 'bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)]'
            }`}
          >
            {busy ? 'Executando...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
