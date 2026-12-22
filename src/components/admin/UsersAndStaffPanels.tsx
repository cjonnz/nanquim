import React, { useMemo, useState } from 'react';
import { Crown, Eye, Search, UserCog, Users, X } from 'lucide-react';
import {
  AccountStatus,
  StaffInvite,
  StaffRole,
  StaffRoleRecord,
  UserAccount,
  UserRole,
} from '../../types';
import { yomiFirestore } from '../../services/yomiFirestore';
import { DeleteButton } from '../ui/DeleteButton';
import { toast } from '../ui/toaster';
import {
  AdminSectionHeader,
  ConfirmModal,
  EmptyState,
  ROLE_MATRIX,
  StatusLabel,
} from './AdminShared';

export const UsersPanel: React.FC<{
  accounts: UserAccount[];
  onReload: () => Promise<void>;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
}> = ({ accounts, onReload, hasMore = false, loadingMore = false, onLoadMore }) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AccountStatus>('ALL');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [pendingChange, setPendingChange] = useState<{
    account: UserAccount;
    nextStatus: AccountStatus;
  } | null>(null);
  const [detailAccount, setDetailAccount] = useState<UserAccount | null>(null);
  const [cleanupReason, setCleanupReason] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const applySuspensionPreset = (days: number | null) => {
    if (days === null) {
      setReason('Suspensão permanente por violação das diretrizes.');
      return;
    }
    const until = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toLocaleDateString('pt-BR');
    setReason(`Suspensão temporária (${days}d — revisar em ${until}).`);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (statusFilter !== 'ALL' && acc.status !== statusFilter) return false;
      if (roleFilter !== 'ALL' && acc.role !== roleFilter) return false;
      if (
        q &&
        !acc.full_name.toLowerCase().includes(q) &&
        !acc.username.toLowerCase().includes(q) &&
        !acc.email.toLowerCase().includes(q) &&
        !acc.uid.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [accounts, search, statusFilter, roleFilter]);

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        title="Usuários"
        subtitle="Consulte contas verificadas, filtre por papel ou status e aplique suspensões com justificativa auditada. A conta OWNER é imutável."
      />

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, @apelido, e-mail ou UID..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-xs text-[var(--color-text)]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | AccountStatus)}
          className="text-xs px-3 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text)]"
        >
          <option value="ALL">Todos os status</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="SUSPENDED">SUSPENDED</option>
          <option value="BANNED">BANNED</option>
        </select>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as 'ALL' | UserRole)}
          className="text-xs px-3 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text)]"
        >
          <option value="ALL">Todos os papéis</option>
          <option value="OWNER">OWNER</option>
          <option value="ADMIN">ADMIN</option>
          <option value="MODERATOR">MODERATOR</option>
          <option value="EDITOR">EDITOR</option>
          <option value="READER">READER</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Nenhuma conta encontrada"
          description="Ajuste a busca ou os filtros para localizar contas verificadas."
          icon={<Users size={18} />}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--color-border-strong)] text-[var(--color-text-muted)] bg-[var(--color-background)]/60">
              <tr>
                <th className="p-3">Leitor</th>
                <th className="p-3">Contato / UID</th>
                <th className="p-3">Papel</th>
                <th className="p-3">Atividade</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Detalhes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-strong)]">
              {filtered.map((acc) => {
                const lockedOwner = acc.role === 'OWNER';
                return (
                  <tr key={acc.uid} className="hover:bg-[var(--color-surface-hover)]">
                    <td className="p-3">
                      <div className="font-semibold text-[var(--color-text)]">{acc.full_name}</div>
                      <div className="font-mono text-[11px] text-[var(--color-text-muted)]">@{acc.username}</div>
                    </td>
                    <td className="p-3">
                      <div className="text-[var(--color-text)]">{acc.email}</div>
                      <div className="font-mono text-[10px] text-[var(--color-text-muted)] truncate max-w-[200px]">
                        {acc.uid}
                      </div>
                    </td>
                    <td className="p-3">
                      <StatusLabel
                        label={acc.role}
                        variant={acc.role === 'OWNER' ? 'accent' : acc.role === 'READER' ? 'muted' : 'ok'}
                      />
                    </td>
                    <td className="p-3 font-mono text-[var(--color-text-muted)]">
                      {acc.chapters_read_count || 0} cap. · {acc.reading_time_minutes || 0}m
                    </td>
                    <td className="p-3">
                      {lockedOwner ? (
                        <span className="inline-flex items-center gap-1 text-amber-300 font-mono text-[11px]">
                          <Crown size={12} /> PROTEGIDO
                        </span>
                      ) : (
                        <div className="space-y-1">
                          <select
                            value={acc.status}
                            onChange={(e) => {
                              const nextStatus = e.target.value as AccountStatus;
                              if (nextStatus === acc.status) return;
                              setReason('');
                              setPendingChange({ account: acc, nextStatus });
                            }}
                            className="px-2 py-1 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-[var(--color-text)]"
                          >
                            <option value="ACTIVE">ACTIVE</option>
                            <option value="SUSPENDED">SUSPENDED</option>
                            <option value="BANNED">BANNED</option>
                          </select>
                          {acc.status_reason && (
                            <p className="text-[10px] text-[var(--color-text-muted)] max-w-[180px] truncate" title={acc.status_reason}>
                              {acc.status_reason}
                            </p>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setCleanupReason('');
                          setDetailAccount(acc);
                        }}
                        className="p-1.5 rounded-lg border border-[var(--color-border-strong)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-primary)] cursor-pointer"
                        title="Inspecionar conta"
                      >
                        <Eye size={13} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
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
            {loadingMore ? 'Carregando...' : 'Carregar mais contas'}
          </button>
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingChange)}
        title={`Alterar status para ${pendingChange?.nextStatus || ''}`}
        description={`Você está alterando o acesso de @${pendingChange?.account.username || ''} (${pendingChange?.account.email || ''}). Essa ação será registrada no log de auditoria.`}
        confirmLabel="Confirmar alteração"
        destructive={pendingChange?.nextStatus === 'BANNED'}
        busy={busy}
        onCancel={() => setPendingChange(null)}
        onConfirm={async () => {
          if (!pendingChange) return;
          setBusy(true);
          try {
            await yomiFirestore.setUserAccountStatus(
              pendingChange.account.uid,
              pendingChange.nextStatus,
              reason,
            );
            await onReload();
            toast.success('Status da conta atualizado e auditado.');
            setPendingChange(null);
          } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Erro ao atualizar status.');
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="space-y-2.5">
          {pendingChange?.nextStatus === 'SUSPENDED' && (
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: '24h', days: 1 },
                { label: '7 dias', days: 7 },
                { label: '30 dias', days: 30 },
                { label: 'Permanente', days: null },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applySuspensionPreset(preset.days)}
                  className="px-2.5 py-1 rounded-md border border-[var(--color-border-strong)] hover:border-[var(--color-primary)] text-[11px] font-mono text-[var(--color-text)] cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}
          <textarea
            rows={2}
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Motivo / justificativa (recomendado para auditoria)..."
            className="w-full text-xs p-2.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-[var(--color-text)] resize-none"
          />
        </div>
      </ConfirmModal>

      {detailAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-[var(--color-border-strong)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-display text-lg font-semibold text-[var(--color-text)] truncate">
                  {detailAccount.full_name}
                </h3>
                <p className="font-mono text-[11px] text-[var(--color-text-muted)] truncate">
                  @{detailAccount.username} · {detailAccount.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailAccount(null)}
                className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
                aria-label="Fechar detalhes"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              {detailAccount.banner_url && (
                <img
                  src={detailAccount.banner_url}
                  alt="Banner do perfil"
                  className="w-full h-24 object-cover rounded-lg border border-[var(--color-border-strong)]"
                />
              )}
              <div className="flex items-center gap-3">
                {detailAccount.avatar_url ? (
                  <img
                    src={detailAccount.avatar_url}
                    alt="Avatar"
                    className="w-12 h-12 rounded-xl object-cover border border-[var(--color-border-strong)]"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-[var(--color-background)] border border-[var(--color-border-strong)] flex items-center justify-center font-mono text-sm text-[var(--color-text-muted)]">
                    {(detailAccount.username || 'U')[0].toUpperCase()}
                  </div>
                )}
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <StatusLabel label={detailAccount.role} variant={detailAccount.role === 'OWNER' ? 'accent' : 'ok'} />
                    <StatusLabel
                      label={detailAccount.status}
                      variant={detailAccount.status === 'ACTIVE' ? 'ok' : detailAccount.status === 'SUSPENDED' ? 'warn' : 'error'}
                    />
                  </div>
                  <p className="font-mono text-[10px] text-[var(--color-text-muted)] truncate">
                    UID: {detailAccount.uid}
                  </p>
                  <p className="font-mono text-[10px] text-[var(--color-text-muted)]">
                    Criado em {new Date(detailAccount.created_at).toLocaleString('pt-BR')} ·{' '}
                    {detailAccount.chapters_read_count || 0} cap. · {detailAccount.reading_time_minutes || 0}m
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] space-y-1">
                <div className="font-mono text-[10px] uppercase text-[var(--color-text-muted)]">Bio</div>
                <p className="text-[var(--color-text)] whitespace-pre-wrap break-words">
                  {detailAccount.bio || 'Sem bio cadastrada.'}
                </p>
              </div>

              {detailAccount.status_reason && (
                <div className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-100">
                  <strong>Motivo do status:</strong> {detailAccount.status_reason}
                </div>
              )}

              {detailAccount.role !== 'OWNER' &&
                (detailAccount.avatar_url || detailAccount.banner_url || detailAccount.bio) && (
                  <div className="pt-2 border-t border-[var(--color-border-strong)] space-y-2.5">
                    <div className="font-semibold text-[var(--color-text)]">
                      Moderação de perfil (limpeza auditada)
                    </div>
                    <input
                      type="text"
                      maxLength={260}
                      value={cleanupReason}
                      onChange={(e) => setCleanupReason(e.target.value)}
                      placeholder="Justificativa opcional para auditoria..."
                      className="w-full px-3 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-[var(--color-text)]"
                    />
                    <div className="flex flex-wrap gap-2">
                      {detailAccount.avatar_url && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              await yomiFirestore.clearUserProfileAbuse(
                                detailAccount.uid,
                                { avatar: true },
                                cleanupReason,
                              );
                              setDetailAccount({ ...detailAccount, avatar_url: '' });
                              await onReload();
                              toast.success('Avatar removido e auditado.');
                            } catch (err: unknown) {
                              toast.error(err instanceof Error ? err.message : 'Erro ao limpar avatar.');
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/10 cursor-pointer disabled:opacity-50"
                        >
                          Limpar avatar
                        </button>
                      )}
                      {detailAccount.banner_url && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              await yomiFirestore.clearUserProfileAbuse(
                                detailAccount.uid,
                                { banner: true },
                                cleanupReason,
                              );
                              setDetailAccount({ ...detailAccount, banner_url: '' });
                              await onReload();
                              toast.success('Banner removido e auditado.');
                            } catch (err: unknown) {
                              toast.error(err instanceof Error ? err.message : 'Erro ao limpar banner.');
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/10 cursor-pointer disabled:opacity-50"
                        >
                          Limpar banner
                        </button>
                      )}
                      {detailAccount.bio && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              await yomiFirestore.clearUserProfileAbuse(
                                detailAccount.uid,
                                { bio: true },
                                cleanupReason,
                              );
                              setDetailAccount({ ...detailAccount, bio: '' });
                              await onReload();
                              toast.success('Bio limpa e auditada.');
                            } catch (err: unknown) {
                              toast.error(err instanceof Error ? err.message : 'Erro ao limpar bio.');
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/10 cursor-pointer disabled:opacity-50"
                        >
                          Limpar bio
                        </button>
                      )}
                    </div>
                  </div>
                )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const StaffPanel: React.FC<{
  staffRoles: StaffRoleRecord[];
  staffInvites: StaffInvite[];
  onReload: () => Promise<void>;
}> = ({ staffRoles, staffInvites, onReload }) => {
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Exclude<StaffRole, 'OWNER'>>('EDITOR');
  const [expiresDays, setExpiresDays] = useState(7);

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        title="Equipe e permissões"
        subtitle="Exclusivo do OWNER (Custom Claim owner: true). Matriz RBAC, convites com expiração e revogação auditada."
      />

      {/* Permission Matrix */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
        {ROLE_MATRIX.map((item) => (
          <div
            key={item.role}
            className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-4 space-y-2"
          >
            <StatusLabel
              label={item.role}
              variant={item.role === 'OWNER' ? 'accent' : item.role === 'READER' ? 'muted' : 'ok'}
            />
            <p className="text-[11px] text-[var(--color-text-muted)] leading-snug">{item.description}</p>
            <ul className="space-y-1 text-[11px] text-[var(--color-text)] list-disc pl-4">
              {item.permissions.map((perm) => (
                <li key={perm}>{perm}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-5 space-y-4">
          <h3 className="font-display text-lg font-semibold text-[var(--color-text)]">
            Convidar membro (e-mail Google verificado)
          </h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await yomiFirestore.inviteStaff(inviteEmail, inviteRole, expiresDays);
                setInviteEmail('');
                await onReload();
                toast.success('Convite registrado com validade!');
              } catch (err: unknown) {
                toast.error(err instanceof Error ? err.message : 'Erro ao convidar.');
              }
            }}
            className="space-y-3"
          >
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="editor@gmail.com"
              className="w-full text-xs px-3 py-2.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-[var(--color-text)]"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as Exclude<StaffRole, 'OWNER'>)}
                className="text-xs px-3 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-[var(--color-text)]"
              >
                <option value="EDITOR">EDITOR</option>
                <option value="MODERATOR">MODERATOR</option>
                <option value="ADMIN">ADMIN</option>
              </select>
              <select
                value={expiresDays}
                onChange={(e) => setExpiresDays(Number(e.target.value))}
                className="text-xs px-3 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-[var(--color-text)]"
              >
                <option value={1}>Expira em 1 dia</option>
                <option value={7}>Expira em 7 dias</option>
                <option value={14}>Expira em 14 dias</option>
                <option value={30}>Expira em 30 dias</option>
              </select>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold cursor-pointer"
            >
              Criar convite
            </button>
          </form>

          <div className="space-y-2 pt-2 border-t border-[var(--color-border-strong)]">
            <h4 className="text-xs font-semibold text-[var(--color-text-muted)]">
              Convites pendentes ({staffInvites.length})
            </h4>
            {staffInvites.length === 0 ? (
              <p className="text-xs text-[var(--color-text-muted)]">Nenhum convite pendente.</p>
            ) : (
              staffInvites.map((inv) => {
                const expired = Boolean(inv.expires_at_ms && inv.expires_at_ms < Date.now());
                return (
                  <div
                    key={inv.email}
                    className="p-3 rounded-lg bg-[var(--color-background)] border border-[var(--color-border-strong)] flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-semibold text-[var(--color-text)]">{inv.email}</div>
                      <div className="font-mono text-[10px] text-[var(--color-text-muted)] flex items-center gap-2">
                        <span>{inv.role}</span>
                        {inv.expires_at && (
                          <span>
                            · exp. {new Date(inv.expires_at).toLocaleDateString('pt-BR')}
                          </span>
                        )}
                        {expired && <StatusLabel label="EXPIRADO" variant="error" />}
                      </div>
                    </div>
                    <DeleteButton
                      label="Revogar"
                      onConfirm={async () => {
                        await yomiFirestore.revokeStaffInvite(inv.email);
                        await onReload();
                        toast.success('Convite revogado.');
                      }}
                    />
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-5 space-y-3">
          <h3 className="font-display text-lg font-semibold text-[var(--color-text)] flex items-center gap-2">
            <UserCog size={16} className="text-[var(--color-primary)]" />
            Equipe ativa ({staffRoles.length})
          </h3>
          {staffRoles.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)]">Nenhum membro registrado em staffRoles.</p>
          ) : (
            staffRoles.map((sr) => (
              <div
                key={sr.uid}
                className="p-3 rounded-lg bg-[var(--color-background)] border border-[var(--color-border-strong)] flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-semibold text-[var(--color-text)]">{sr.email}</div>
                  <div className="font-mono text-[10px] text-[var(--color-text-muted)]">{sr.uid}</div>
                </div>
                {sr.role === 'OWNER' ? (
                  <span className="text-amber-300 font-mono text-[11px] inline-flex items-center gap-1">
                    <Crown size={12} /> OWNER IMUTÁVEL
                  </span>
                ) : (
                  <select
                    value={sr.role}
                    onChange={async (e) => {
                      await yomiFirestore.updateStaffRole(
                        sr.uid,
                        sr.email,
                        e.target.value as StaffRole | 'READER',
                      );
                      await onReload();
                      toast.success('Papel atualizado e auditado.');
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text)]"
                  >
                    <option value="ADMIN">ADMIN</option>
                    <option value="MODERATOR">MODERATOR</option>
                    <option value="EDITOR">EDITOR</option>
                    <option value="READER">Revogar (READER)</option>
                  </select>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
