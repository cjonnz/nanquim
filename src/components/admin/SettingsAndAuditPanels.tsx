import React, { useEffect, useMemo, useState } from 'react';
import { Download, FileText, Lock, Search, Settings } from 'lucide-react';
import { AppSettings, AuditLogItem } from '../../types';
import { yomiFirestore } from '../../services/yomiFirestore';
import { toast } from '../ui/toaster';
import { AdminSectionHeader, ConfirmModal, EmptyState, StatusLabel } from './AdminShared';

export const SettingsPanel: React.FC<{
  appSettings: AppSettings | null;
  isOwner: boolean;
  onUpdated: (next: AppSettings) => void;
}> = ({ appSettings, isOwner, onUpdated }) => {
  const [noticeDraft, setNoticeDraft] = useState(appSettings?.institutional_notice || '');
  const [savingNotice, setSavingNotice] = useState(false);

  useEffect(() => {
    setNoticeDraft(appSettings?.institutional_notice || '');
  }, [appSettings?.institutional_notice]);
  const [pendingCritical, setPendingCritical] = useState<{
    key: 'maintenance_mode' | 'allow_new_registrations';
    label: string;
    nextValue: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!appSettings) {
    return (
      <EmptyState
        title="Configurações indisponíveis"
        description="Não foi possível carregar appSettings/platform no Firestore."
        icon={<Settings size={18} />}
      />
    );
  }

  const flags: Array<{
    key:
      | 'maintenance_mode'
      | 'allow_new_registrations'
      | 'comments_enabled'
      | 'adSenseReady';
    label: string;
    description: string;
    critical: boolean;
  }> = [
    {
      key: 'maintenance_mode',
      label: 'Modo de manutenção',
      description: 'Ativa aviso global de manutenção para operações sensíveis ou migrações.',
      critical: true,
    },
    {
      key: 'allow_new_registrations',
      label: 'Permitir novos cadastros',
      description: 'Controla se novos leitores podem concluir registro na plataforma.',
      critical: true,
    },
    {
      key: 'comments_enabled',
      label: 'Comentários da comunidade',
      description: 'Habilita ou pausa novas postagens de comentários em obras e capítulos.',
      critical: false,
    },
    {
      key: 'adSenseReady',
      label: 'Espaços publicitários fora do leitor',
      description: 'Ativa áreas institucionais de anúncios apenas em páginas de navegação.',
      critical: false,
    },
  ];

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        title="Configurações"
        subtitle="Controles operacionais globais salvos em appSettings/platform com auditoria e proteção contra sobrescrita concorrente."
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 space-y-3">
          {flags.map((flag) => {
            const locked = flag.critical && !isOwner;
            return (
              <div
                key={flag.key}
                className="p-4 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] flex items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--color-text)]">{flag.label}</span>
                    {flag.critical && (
                      <StatusLabel label="CRÍTICO · OWNER" variant="accent" />
                    )}
                    {locked && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[var(--color-text-muted)]">
                        <Lock size={11} /> Bloqueado
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--color-text-muted)]">{flag.description}</p>
                </div>
                <input
                  type="checkbox"
                  disabled={locked}
                  checked={appSettings[flag.key]}
                  onChange={async (e) => {
                    const nextVal = e.target.checked;
                    if (flag.critical) {
                      setPendingCritical({
                        key: flag.key as 'maintenance_mode' | 'allow_new_registrations',
                        label: flag.label,
                        nextValue: nextVal,
                      });
                      return;
                    }
                    try {
                      const updated = await yomiFirestore.saveAppSettings(
                        { [flag.key]: nextVal },
                        appSettings.updated_at,
                      );
                      onUpdated(updated);
                      toast.success('Configuração atualizada e auditada.');
                    } catch (err: unknown) {
                      toast.error(err instanceof Error ? err.message : 'Erro ao salvar.');
                    }
                  }}
                  className="w-4 h-4 accent-[var(--color-primary)] cursor-pointer disabled:opacity-40"
                />
              </div>
            );
          })}
        </div>

        <div className="xl:col-span-5 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-5 space-y-4 h-fit">
          <div>
            <h3 className="font-display text-lg font-semibold text-[var(--color-text)]">
              Aviso institucional
            </h3>
            <p className="text-xs text-[var(--color-text-muted)] mt-1">
              Mensagem curta opcional exibida em comunicações da plataforma (máx. 300 caracteres).
            </p>
          </div>
          <textarea
            rows={4}
            maxLength={300}
            value={noticeDraft}
            onChange={(e) => setNoticeDraft(e.target.value)}
            placeholder="Ex.: Manutenção programada domingo às 03h (BRT)."
            className="w-full text-xs p-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-[var(--color-text)] resize-none"
          />
          <button
            type="button"
            disabled={savingNotice}
            onClick={async () => {
              setSavingNotice(true);
              try {
                const updated = await yomiFirestore.saveAppSettings(
                  { institutional_notice: noticeDraft },
                  appSettings.updated_at,
                );
                onUpdated(updated);
                toast.success('Aviso institucional salvo!');
              } catch (err: unknown) {
                toast.error(err instanceof Error ? err.message : 'Erro ao salvar aviso.');
              } finally {
                setSavingNotice(false);
              }
            }}
            className="w-full py-2.5 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            {savingNotice ? 'Salvando...' : 'Salvar aviso institucional'}
          </button>
          <p className="font-mono text-[10px] text-[var(--color-text-muted)]">
            Última atualização: {new Date(appSettings.updated_at).toLocaleString('pt-BR')}
          </p>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(pendingCritical)}
        title={`Confirmar alteração crítica`}
        description={`Deseja ${pendingCritical?.nextValue ? 'ATIVAR' : 'DESATIVAR'} “${pendingCritical?.label || ''}”? Essa ação afeta todos os usuários e exige permissão OWNER.`}
        confirmLabel="Aplicar alteração"
        destructive={pendingCritical?.key === 'maintenance_mode' && pendingCritical.nextValue}
        busy={busy}
        onCancel={() => setPendingCritical(null)}
        onConfirm={async () => {
          if (!pendingCritical) return;
          setBusy(true);
          try {
            const updated = await yomiFirestore.saveAppSettings(
              { [pendingCritical.key]: pendingCritical.nextValue },
              appSettings.updated_at,
            );
            onUpdated(updated);
            toast.success('Configuração crítica salva e auditada.');
            setPendingCritical(null);
          } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Falha ao atualizar configuração.');
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
};

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  return `"${str.replace(/"/g, '""')}"`;
}

export const AuditPanel: React.FC<{
  logs: AuditLogItem[];
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
}> = ({ logs, hasMore = false, loadingMore = false, onLoadMore }) => {
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [targetFilter, setTargetFilter] = useState('ALL');
  const [resultFilter, setResultFilter] = useState<'ALL' | 'SUCCESS' | 'FAILURE'>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const uniqueActions = useMemo(
    () => Array.from(new Set(logs.map((l) => l.action))).sort(),
    [logs],
  );
  const uniqueTargets = useMemo(
    () => Array.from(new Set(logs.map((l) => l.target_type))).sort(),
    [logs],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (actionFilter !== 'ALL' && l.action !== actionFilter) return false;
      if (targetFilter !== 'ALL' && l.target_type !== targetFilter) return false;
      if (resultFilter !== 'ALL' && (l.result || 'SUCCESS') !== resultFilter) return false;
      if (dateFrom && l.created_at.slice(0, 10) < dateFrom) return false;
      if (dateTo && l.created_at.slice(0, 10) > dateTo) return false;
      if (
        q &&
        !l.actor_email.toLowerCase().includes(q) &&
        !l.details.toLowerCase().includes(q) &&
        !l.target_id.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [logs, search, actionFilter, targetFilter, resultFilter, dateFrom, dateTo]);

  const handleExportCsv = () => {
    const header = ['id', 'created_at', 'action', 'target_type', 'target_id', 'result', 'actor_email', 'actor_role', 'details'];
    const rows = filtered.map((l) =>
      [l.id, l.created_at, l.action, l.target_type, l.target_id, l.result || 'SUCCESS', l.actor_email, l.actor_role, l.details]
        .map(escapeCsvCell)
        .join(','),
    );
    downloadTextFile(`nanquim-auditoria-${new Date().toISOString().slice(0, 10)}.csv`, [header.join(','), ...rows].join('\n'), 'text/csv;charset=utf-8;');
    toast.success(`${filtered.length} registro(s) exportados em CSV.`);
  };

  const handleExportJson = () => {
    downloadTextFile(`nanquim-auditoria-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(filtered, null, 2), 'application/json;charset=utf-8;');
    toast.success(`${filtered.length} registro(s) exportados em JSON.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <AdminSectionHeader
          title="Auditoria"
          subtitle="Trilha imutável (append-only) de ações administrativas. Não armazena tokens, senhas ou segredos."
        />
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportCsv}
            className="px-3 py-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] hover:border-[var(--color-primary)] text-xs text-[var(--color-text)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Download size={13} /> CSV
          </button>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportJson}
            className="px-3 py-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] hover:border-[var(--color-primary)] text-xs text-[var(--color-text)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Download size={13} /> JSON
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        <div className="relative lg:col-span-2">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Ator, recurso ou detalhe..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-xs text-[var(--color-text)]"
          />
        </div>
        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="text-xs px-2.5 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text)]"
        >
          <option value="ALL">Todas ações</option>
          {uniqueActions.map((act) => (
            <option key={act} value={act}>
              {act}
            </option>
          ))}
        </select>
        <select
          value={targetFilter}
          onChange={(e) => setTargetFilter(e.target.value)}
          className="text-xs px-2.5 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text)]"
        >
          <option value="ALL">Todos recursos</option>
          {uniqueTargets.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select
          value={resultFilter}
          onChange={(e) => setResultFilter(e.target.value as 'ALL' | 'SUCCESS' | 'FAILURE')}
          className="text-xs px-2.5 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text)]"
        >
          <option value="ALL">Todos resultados</option>
          <option value="SUCCESS">SUCCESS</option>
          <option value="FAILURE">FAILURE</option>
        </select>
        <div className="flex gap-1.5">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-1/2 text-[11px] px-2 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text)]"
            title="Data inicial"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-1/2 text-[11px] px-2 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text)]"
            title="Data final"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Nenhum registro encontrado"
          description="Não há eventos de auditoria correspondentes aos filtros atuais."
          icon={<FileText size={18} />}
        />
      ) : (
        <div className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] divide-y divide-[var(--color-border-strong)]">
          {filtered.map((log) => (
            <div key={log.id} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-xs">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold text-[var(--color-primary)]">{log.action}</span>
                  <StatusLabel label={log.target_type} variant="muted" />
                  <StatusLabel
                    label={log.result || 'SUCCESS'}
                    variant={log.result === 'FAILURE' ? 'error' : 'ok'}
                  />
                </div>
                <p className="text-[var(--color-text)] break-words">{log.details}</p>
                <p className="font-mono text-[10px] text-[var(--color-text-muted)]">
                  Ator: {log.actor_email} ({log.actor_role}) · Alvo: {log.target_id}
                </p>
              </div>
              <span className="font-mono text-[11px] text-[var(--color-text-muted)] whitespace-nowrap shrink-0">
                {new Date(log.created_at).toLocaleString('pt-BR')}
              </span>
            </div>
          ))}
        </div>
      )}

      {hasMore && onLoadMore && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            disabled={loadingMore}
            onClick={onLoadMore}
            className="px-4 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] hover:border-[var(--color-primary)] text-xs font-mono text-[var(--color-text)] cursor-pointer disabled:opacity-50"
          >
            {loadingMore ? 'Carregando...' : 'Carregar mais registros'}
          </button>
        </div>
      )}
    </div>
  );
};
