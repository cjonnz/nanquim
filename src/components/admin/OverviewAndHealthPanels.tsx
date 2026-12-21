import React from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FileWarning,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import {
  AppSettings,
  AuditLogItem,
  ProcessingUploadJob,
  ReportItem,
  Series,
  SeriesFormat,
  SystemHealthSnapshot,
} from '../../types';
import { getFormatMeta, resolveSeriesFormat, SERIES_FORMATS } from '../../utils/seriesFormat';
import {
  AdminKpi,
  AdminModuleId,
  AdminSectionHeader,
  EmptyState,
  StatusLabel,
} from './AdminShared';

export const OverviewPanel: React.FC<{
  counts: {
    seriesCount: number | null;
    chaptersCount: number | null;
    usersCount: number | null;
    openReportsCount: number | null;
    failedUploadsCount: number | null;
  };
  seriesList: Series[];
  reports: ReportItem[];
  uploads: ProcessingUploadJob[];
  auditLogs: AuditLogItem[];
  appSettings: AppSettings | null;
  isOwnerClaim: boolean;
  canManageUsers: boolean;
  onNavigate: (tab: AdminModuleId) => void;
  onOpenCatalogFormat?: (format: 'ALL' | SeriesFormat) => void;
  onRefresh: () => void;
  refreshing: boolean;
}> = ({
  counts,
  seriesList,
  reports,
  uploads,
  auditLogs,
  appSettings,
  isOwnerClaim,
  canManageUsers,
  onNavigate,
  onOpenCatalogFormat,
  onRefresh,
  refreshing,
}) => {
  const openReports =
    counts.openReportsCount ?? reports.filter((r) => r.status === 'OPEN').length;
  const failedUploads =
    counts.failedUploadsCount ?? uploads.filter((u) => u.stage === 'FAILED').length;
  const publishedWorks = seriesList.filter((s) => s.published).length;
  const draftWorks = seriesList.filter((s) => !s.published).length;

  const alerts: Array<{ id: string; level: 'warn' | 'error'; text: string; action?: () => void; actionLabel?: string }> = [];
  if (appSettings?.maintenance_mode) {
    alerts.push({
      id: 'maintenance',
      level: 'error',
      text: 'Modo de manutenção ativo na plataforma.',
      action: canManageUsers ? () => onNavigate('SETTINGS') : undefined,
      actionLabel: 'Revisar',
    });
  }
  if (openReports > 0) {
    alerts.push({
      id: 'reports',
      level: 'warn',
      text: `${openReports} denúncia(s) aguardando análise de moderação.`,
      action: () => onNavigate('MODERATION'),
      actionLabel: 'Abrir fila',
    });
  }
  if (failedUploads > 0) {
    alerts.push({
      id: 'uploads',
      level: 'error',
      text: `${failedUploads} processamento(s) de PDF terminaram com falha.`,
      action: () => onNavigate('UPLOADS'),
      actionLabel: 'Ver falhas',
    });
  }
  if (!isOwnerClaim) {
    alerts.push({
      id: 'claim',
      level: 'warn',
      text: 'Sessão sem Custom Claim owner: true (ações exclusivas de OWNER permanecem bloqueadas pelas regras).',
      action: () => onNavigate('HEALTH'),
      actionLabel: 'Diagnóstico',
    });
  }

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        title="Visão geral"
        subtitle="Indicadores reais consultados diretamente no Cloud Firestore e alertas operacionais."
        actions={
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="px-3.5 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] hover:border-[var(--color-primary)] text-xs font-medium text-[var(--color-text)] inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
            Atualizar dados
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <AdminKpi
          label="Obras no catálogo"
          value={counts.seriesCount ?? seriesList.length}
          hint={`${publishedWorks} publicadas · ${draftWorks} rascunhos`}
          tone="accent"
          icon={<BookOpen size={16} />}
        />
        <AdminKpi
          label="Capítulos registrados"
          value={counts.chaptersCount ?? '—'}
          hint="Contagem agregada no Firestore"
          tone="purple"
          icon={<Activity size={16} />}
        />
        <AdminKpi
          label="Contas verificadas"
          value={canManageUsers ? (counts.usersCount ?? '—') : 'Restrito'}
          hint={canManageUsers ? 'Acesso autorizado (ADMIN/OWNER)' : 'Requer papel ADMIN ou OWNER'}
          icon={<Users size={16} />}
        />
        <AdminKpi
          label="Pendências abertas"
          value={openReports + failedUploads}
          hint={`${openReports} denúncia(s) · ${failedUploads} falha(s) PDF`}
          tone={openReports + failedUploads > 0 ? 'warn' : 'default'}
          icon={<ShieldAlert size={16} />}
        />
      </div>

      {/* Format distribution strip — click any segment to filter Catalog */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {SERIES_FORMATS.map((fmt) => {
          const items = seriesList.filter((s) => resolveSeriesFormat(s) === fmt.id);
          const chaptersSum = items.reduce((acc, s) => acc + (s.chapters_count || 0), 0);
          const meta = getFormatMeta(fmt.id);
          return (
            <button
              key={fmt.id}
              type="button"
              onClick={() => {
                if (onOpenCatalogFormat) onOpenCatalogFormat(fmt.id);
                else onNavigate('CATALOG');
              }}
              className="text-left p-4 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] hover:border-[var(--color-primary)]/55 transition-colors flex items-center justify-between gap-3 cursor-pointer group"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: meta.dotColor }}
                  />
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[var(--color-text-muted)]">
                    {fmt.plural}
                  </span>
                </div>
                <p className="font-display text-2xl font-semibold text-[var(--color-text)] tabular-nums">
                  {items.length}
                </p>
                <p className="font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums">
                  {chaptersSum} capítulo{chaptersSum === 1 ? '' : 's'}
                </p>
              </div>
              <span className="text-[11px] font-medium text-[var(--color-text-muted)] group-hover:text-[var(--color-primary)] transition-colors shrink-0">
                Filtrar →
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-5 space-y-3">
          <h3 className="font-display text-lg font-semibold text-[var(--color-text)] flex items-center gap-2">
            <AlertTriangle size={16} className="text-amber-300" />
            Alertas operacionais
          </h3>
          {alerts.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)] py-4">
              Nenhum alerta ativo neste momento.
            </p>
          ) : (
            <div className="space-y-2.5">
              {alerts.map((al) => (
                <div
                  key={al.id}
                  className="p-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] flex items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5 text-xs">
                    {al.level === 'error' ? (
                      <XCircle size={15} className="text-rose-400 shrink-0 mt-0.5" />
                    ) : (
                      <FileWarning size={15} className="text-amber-300 shrink-0 mt-0.5" />
                    )}
                    <span className="text-[var(--color-text)] leading-snug">{al.text}</span>
                  </div>
                  {al.action && al.actionLabel && (
                    <button
                      type="button"
                      onClick={al.action}
                      className="px-2.5 py-1 rounded-md border border-[var(--color-border-strong)] hover:border-[var(--color-primary)] text-[11px] font-medium text-[var(--color-text)] whitespace-nowrap cursor-pointer"
                    >
                      {al.actionLabel}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-7 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-[var(--color-text)]">
              Atividade recente (Auditoria)
            </h3>
            {canManageUsers && (
              <button
                type="button"
                onClick={() => onNavigate('AUDIT')}
                className="text-xs text-[var(--color-primary)] hover:underline cursor-pointer"
              >
                Ver tudo
              </button>
            )}
          </div>
          {!canManageUsers ? (
            <p className="text-xs text-[var(--color-text-muted)] py-4">
              Logs completos de auditoria estão disponíveis apenas para ADMIN e OWNER.
            </p>
          ) : auditLogs.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)] py-4">
              Nenhum evento administrativo registrado ainda no Firestore.
            </p>
          ) : (
            <div className="divide-y divide-[var(--color-border-strong)]">
              {auditLogs.slice(0, 6).map((log) => (
                <div key={log.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] text-[var(--color-primary)] font-semibold">
                        {log.action}
                      </span>
                      <StatusLabel
                        label={log.result || 'SUCCESS'}
                        variant={log.result === 'FAILURE' ? 'error' : 'ok'}
                      />
                    </div>
                    <p className="text-[var(--color-text)] truncate">{log.details}</p>
                    <p className="text-[11px] text-[var(--color-text-muted)] font-mono">
                      {log.actor_email} · {log.actor_role}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-[var(--color-text-muted)] whitespace-nowrap shrink-0">
                    {new Date(log.created_at).toLocaleString('pt-BR')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export const HealthPanel: React.FC<{
  snapshot: SystemHealthSnapshot | null;
  loading: boolean;
  onRunChecks: () => void;
  onRefreshClaims: () => void;
  refreshingClaims: boolean;
}> = ({ snapshot, loading, onRunChecks, onRefreshClaims, refreshingClaims }) => (
  <div className="space-y-6">
    <AdminSectionHeader
      title="Saúde do sistema"
      subtitle="Diagnóstico real do cliente: autenticação, Custom Claims, leitura no Firestore, configuração de Storage e falhas de PDF."
      actions={
        <>
          <button
            type="button"
            onClick={onRefreshClaims}
            disabled={refreshingClaims}
            className="px-3.5 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] hover:border-[var(--color-manhwa)] text-xs font-medium text-[var(--color-text)] inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <ShieldCheck size={14} className={refreshingClaims ? 'animate-pulse' : ''} />
            Revalidar Claims
          </button>
          <button
            type="button"
            onClick={onRunChecks}
            disabled={loading}
            className="px-3.5 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-xs font-semibold text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            Executar diagnóstico
          </button>
        </>
      }
    />

    {!snapshot ? (
      <EmptyState
        title="Nenhum diagnóstico executado"
        description="Clique em “Executar diagnóstico” para testar conectividade e permissões em tempo real."
        icon={<Activity size={18} />}
      />
    ) : (
      <>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-4 space-y-1">
            <div className="text-[11px] text-[var(--color-text-muted)]">Versão da aplicação</div>
            <div className="font-mono text-sm font-semibold text-[var(--color-text)]">
              v{snapshot.appVersion}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-4 space-y-1">
            <div className="text-[11px] text-[var(--color-text-muted)]">Projeto Firebase</div>
            <div className="font-mono text-sm font-semibold text-[var(--color-text)] truncate">
              {snapshot.projectId}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-4 space-y-1">
            <div className="text-[11px] text-[var(--color-text-muted)]">Banco Firestore</div>
            <div className="font-mono text-xs font-semibold text-[var(--color-text)] truncate" title={snapshot.databaseId}>
              {snapshot.databaseId}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-4 space-y-1">
            <div className="text-[11px] text-[var(--color-text-muted)]">Última verificação</div>
            <div className="font-mono text-xs font-semibold text-[var(--color-text)]">
              {new Date(snapshot.checkedAt).toLocaleString('pt-BR')}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] divide-y divide-[var(--color-border-strong)]">
          {snapshot.checks.map((chk) => (
            <div key={chk.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                {chk.status === 'OK' ? (
                  <CheckCircle2 size={18} className="text-emerald-400 shrink-0 mt-0.5" />
                ) : chk.status === 'WARN' ? (
                  <AlertTriangle size={18} className="text-amber-300 shrink-0 mt-0.5" />
                ) : (
                  <XCircle size={18} className="text-rose-400 shrink-0 mt-0.5" />
                )}
                <div className="space-y-0.5">
                  <div className="text-sm font-semibold text-[var(--color-text)]">{chk.label}</div>
                  <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">{chk.detail}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {typeof chk.latencyMs === 'number' && (
                  <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                    {chk.latencyMs} ms
                  </span>
                )}
                <StatusLabel
                  label={chk.status}
                  variant={chk.status === 'OK' ? 'ok' : chk.status === 'WARN' ? 'warn' : 'error'}
                />
              </div>
            </div>
          ))}
        </div>
      </>
    )}
  </div>
);
