import React, { useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  Flag,
  MessageSquare,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { CommentItem, ReportItem, SuggestionItem } from '../../types';
import { yomiFirestore } from '../../services/yomiFirestore';
import { DeleteButton } from '../ui/DeleteButton';
import { toast } from '../ui/toaster';
import { AdminSectionHeader, EmptyState, StatusLabel } from './AdminShared';

export const ModerationPanel: React.FC<{
  reports: ReportItem[];
  suggestions: SuggestionItem[];
  onReload: () => Promise<void>;
}> = ({ reports, suggestions, onReload }) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | ReportItem['status']>('OPEN');
  const [typeFilter, setTypeFilter] = useState<'ALL' | ReportItem['target_type']>('ALL');
  const [sugStatusFilter, setSugStatusFilter] = useState<'ALL' | SuggestionItem['status']>('ALL');
  const [sugCategoryFilter, setSugCategoryFilter] = useState<'ALL' | SuggestionItem['category']>('ALL');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [adminResponses, setAdminResponses] = useState<Record<string, string>>({});

  const filteredReports = useMemo(
    () =>
      reports.filter((r) => {
        if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
        if (typeFilter !== 'ALL' && r.target_type !== typeFilter) return false;
        return true;
      }),
    [reports, statusFilter, typeFilter],
  );

  const filteredSuggestions = useMemo(
    () =>
      suggestions.filter((s) => {
        if (sugStatusFilter !== 'ALL' && s.status !== sugStatusFilter) return false;
        if (sugCategoryFilter !== 'ALL' && s.category !== sugCategoryFilter) return false;
        return true;
      }),
    [suggestions, sugStatusFilter, sugCategoryFilter],
  );

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        title="Moderação"
        subtitle="Fila de denúncias com registro de justificativa e triagem das sugestões da comunidade."
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-lg font-semibold text-[var(--color-text)]">
              Denúncias ({filteredReports.length})
            </h3>
            <div className="flex gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ReportItem['status'])}
                className="text-xs px-2.5 py-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text)]"
              >
                <option value="ALL">Todos status</option>
                <option value="OPEN">Abertas</option>
                <option value="RESOLVED">Resolvidas</option>
                <option value="DISMISSED">Descartadas</option>
              </select>
              <select
                value={typeFilter}
                onChange={(e) =>
                  setTypeFilter(e.target.value as 'ALL' | ReportItem['target_type'])
                }
                className="text-xs px-2.5 py-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text)]"
              >
                <option value="ALL">Todos tipos</option>
                <option value="COMMENT">Comentário</option>
                <option value="SERIES">Obra</option>
                <option value="CHAPTER">Capítulo</option>
              </select>
            </div>
          </div>

          {filteredReports.length === 0 ? (
            <EmptyState
              title="Nenhuma denúncia neste filtro"
              description="Quando leitores denunciarem conteúdos, os casos aparecerão aqui."
              icon={<ShieldAlert size={18} />}
            />
          ) : (
            <div className="space-y-3">
              {filteredReports.map((rep) => (
                <div
                  key={rep.id}
                  className="p-4 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] space-y-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-mono text-[11px]">
                      <span className="text-[var(--color-text)] font-semibold">{rep.target_type}</span>
                      <span className="text-[var(--color-text-muted)]">por @{rep.reporter_username}</span>
                    </div>
                    <StatusLabel
                      label={rep.status}
                      variant={
                        rep.status === 'OPEN'
                          ? 'warn'
                          : rep.status === 'RESOLVED'
                            ? 'ok'
                            : 'muted'
                      }
                    />
                  </div>
                  <p className="text-[var(--color-text)] leading-relaxed">{rep.reason}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-[var(--color-text-muted)]">
                    <span>
                      Alvo: {rep.target_id} · {new Date(rep.created_at).toLocaleString('pt-BR')}
                    </span>
                    {(rep.target_type === 'SERIES' || rep.target_type === 'CHAPTER' || rep.series_id) && (
                      <button
                        type="button"
                        onClick={() => {
                          const sid = rep.series_id || (rep.target_type === 'SERIES' ? rep.target_id : '');
                          if (!sid) return;
                          window.location.hash =
                            rep.target_type === 'CHAPTER'
                              ? `#/reader/${encodeURIComponent(sid)}/${encodeURIComponent(rep.target_id)}`
                              : `#/series/${encodeURIComponent(sid)}`;
                        }}
                        className="inline-flex items-center gap-1 text-[var(--color-gold)] hover:underline cursor-pointer"
                      >
                        <ExternalLink size={11} /> Abrir conteúdo
                      </button>
                    )}
                  </div>

                  {rep.resolution_note && (
                    <p className="text-[11px] text-[var(--color-text-muted)] bg-[var(--color-background)] border border-[var(--color-border-strong)] rounded-md px-2.5 py-1.5">
                      Nota: {rep.resolution_note}
                    </p>
                  )}

                  {rep.status === 'OPEN' && (
                    <div className="space-y-2 pt-1">
                      <input
                        type="text"
                        maxLength={500}
                        value={notes[rep.id] ?? ''}
                        onChange={(e) =>
                          setNotes((prev) => ({ ...prev, [rep.id]: e.target.value }))
                        }
                        placeholder="Justificativa / decisão da moderação..."
                        className="w-full px-3 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-[var(--color-text)]"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await yomiFirestore.resolveReport(rep.id, 'RESOLVED', notes[rep.id]);
                            await onReload();
                            toast.success('Denúncia resolvida e auditada.');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check size={12} /> Resolver
                        </button>
                        {rep.target_type === 'COMMENT' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await yomiFirestore.moderateComment(
                                rep.target_id,
                                'HIDDEN',
                                notes[rep.id] || `Ocultado via denúncia ${rep.id}`,
                              );
                              await yomiFirestore.resolveReport(
                                rep.id,
                                'RESOLVED',
                                notes[rep.id] || 'Comentário ocultado pela moderação.',
                              );
                              await onReload();
                              toast.success('Comentário ocultado e denúncia resolvida.');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white inline-flex items-center gap-1 cursor-pointer"
                          >
                            <EyeOff size={12} /> Ocultar comentário e resolver
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            await yomiFirestore.resolveReport(rep.id, 'DISMISSED', notes[rep.id]);
                            await onReload();
                            toast.success('Denúncia descartada.');
                          }}
                          className="px-3 py-1.5 rounded-lg border border-[var(--color-border-strong)] text-[var(--color-text)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <XCircle size={12} /> Descartar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="xl:col-span-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-lg font-semibold text-[var(--color-text)]">
              Sugestões ({filteredSuggestions.length})
            </h3>
            <div className="flex gap-1.5">
              <select
                value={sugCategoryFilter}
                onChange={(e) => setSugCategoryFilter(e.target.value as 'ALL' | SuggestionItem['category'])}
                className="text-xs px-2 py-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text)]"
              >
                <option value="ALL">Todas categorias</option>
                <option value="OBRA">Obra</option>
                <option value="RECURSO">Recurso</option>
                <option value="CORRECAO">Correção</option>
              </select>
              <select
                value={sugStatusFilter}
                onChange={(e) => setSugStatusFilter(e.target.value as 'ALL' | SuggestionItem['status'])}
                className="text-xs px-2 py-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text)]"
              >
                <option value="ALL">Todos status</option>
                <option value="PENDENTE">Pendente</option>
                <option value="EM_ANALISE">Em análise</option>
                <option value="APROVADA">Aprovada</option>
                <option value="IMPLEMENTADA">Implementada</option>
                <option value="RECUSADA">Recusada</option>
              </select>
            </div>
          </div>
          {filteredSuggestions.length === 0 ? (
            <EmptyState
              title="Nenhuma sugestão neste filtro"
              description="Pedidos de obras e melhorias enviados por leitores aparecerão aqui."
              icon={<Flag size={18} />}
            />
          ) : (
            <div className="space-y-3">
              {filteredSuggestions.map((sug) => (
                <div
                  key={sug.id}
                  className="p-4 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] space-y-2.5 text-xs"
                >
                  <div className="flex justify-between items-center gap-2 font-mono text-[11px]">
                    <span className="text-[var(--color-text-muted)] truncate">
                      @{sug.username} · {sug.category} · {sug.votes_count} voto(s)
                    </span>
                    <StatusLabel label={sug.status} variant="accent" />
                  </div>
                  <div className="font-semibold text-[var(--color-text)]">{sug.title}</div>
                  {sug.description && (
                    <p className="text-[11px] text-[var(--color-text-muted)] line-clamp-2">{sug.description}</p>
                  )}
                  <input
                    type="text"
                    value={adminResponses[sug.id] ?? sug.admin_response ?? ''}
                    onChange={(e) =>
                      setAdminResponses((prev) => ({ ...prev, [sug.id]: e.target.value }))
                    }
                    placeholder="Resposta oficial..."
                    className="w-full px-3 py-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-[var(--color-text)]"
                  />
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex gap-1.5 flex-wrap">
                      {(['EM_ANALISE', 'APROVADA', 'IMPLEMENTADA', 'RECUSADA'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={async () => {
                            await yomiFirestore.updateSuggestionAdmin(
                              sug.id,
                              st,
                              adminResponses[sug.id] ?? sug.admin_response,
                            );
                            await yomiFirestore.appendAuditLog({
                              action: 'SUGGESTION_STATUS_UPDATE',
                              targetType: 'SUGGESTION',
                              targetId: sug.id,
                              result: 'SUCCESS',
                              details: `Sugestão "${sug.title}" marcada como ${st}`,
                            });
                            await onReload();
                            toast.success(`Sugestão marcada como ${st}.`);
                          }}
                          className="px-2.5 py-1 rounded-md border border-[var(--color-border-strong)] hover:border-[var(--color-primary)] text-[11px] cursor-pointer"
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                    <DeleteButton
                      label="Excluir"
                      onConfirm={async () => {
                        await yomiFirestore.deleteSuggestion(sug.id);
                        await onReload();
                        toast.success('Sugestão removida.');
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const CommunityPanel: React.FC<{
  comments: CommentItem[];
  onReload: () => Promise<void>;
}> = ({ comments, onReload }) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | CommentItem['status']>('ALL');
  const [spoilerOnly, setSpoilerOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [modNotes, setModNotes] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return comments.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (spoilerOnly && !c.is_spoiler) return false;
      if (
        q &&
        !c.content.toLowerCase().includes(q) &&
        !c.username.toLowerCase().includes(q) &&
        !c.series_id.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [comments, statusFilter, spoilerOnly, search]);

  const repeatOffenders = useMemo(() => {
    const map = new Map<string, { username: string; count: number }>();
    for (const c of comments) {
      // Only moderated/hidden comments count as occurrences; self-deleted comments do not penalize authors.
      if (c.status === 'HIDDEN') {
        const entry = map.get(c.user_id) || { username: c.username, count: 0 };
        entry.count += 1;
        map.set(c.user_id, entry);
      }
    }
    return Array.from(map.entries())
      .map(([uid, info]) => ({ uid, ...info }))
      .filter((x) => x.count >= 1)
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [comments]);

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        title="Comunidade"
        subtitle="Gerencie comentários, marcações de spoiler e acompanhe autores com ocorrências de moderação."
      />

      {repeatOffenders.length > 0 && (
        <div className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-4 space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-amber-300">
            Histórico de ocorrências por autor
          </h3>
          <div className="flex flex-wrap gap-2">
            {repeatOffenders.map((off) => (
              <div
                key={off.uid}
                className="px-3 py-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-xs font-mono"
              >
                <span className="text-[var(--color-text)]">@{off.username}</span>{' '}
                <span className="text-amber-300">· {off.count} ocorrência(s)</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por texto, @autor ou obra..."
          className="flex-1 min-w-[200px] text-xs px-3 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text)]"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | CommentItem['status'])}
          className="text-xs px-3 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text)]"
        >
          <option value="ALL">Todos status</option>
          <option value="VISIBLE">Visíveis</option>
          <option value="HIDDEN">Ocultos</option>
          <option value="DELETED">Removidos</option>
        </select>
        <label className="flex items-center gap-2 text-xs text-[var(--color-text)] px-3 py-2 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] cursor-pointer">
          <input
            type="checkbox"
            checked={spoilerOnly}
            onChange={(e) => setSpoilerOnly(e.target.checked)}
            className="accent-[var(--color-primary)]"
          />
          Somente spoilers
        </label>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Nenhum comentário encontrado"
          description="Não há comentários correspondentes aos filtros aplicados."
          icon={<MessageSquare size={18} />}
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((c) => (
            <div
              key={c.id}
              className="p-4 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] space-y-2.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold text-[var(--color-text)]">@{c.username}</span>
                  <button
                    type="button"
                    onClick={() => {
                      window.location.hash = c.chapter_id
                        ? `#/reader/${encodeURIComponent(c.series_id)}/${encodeURIComponent(c.chapter_id)}`
                        : `#/series/${encodeURIComponent(c.series_id)}`;
                    }}
                    className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--color-gold)] hover:underline cursor-pointer"
                  >
                    <ExternalLink size={10} />
                    {c.series_id}
                    {c.chapter_id ? ` / ${c.chapter_id}` : ''}
                  </button>
                  {c.parent_comment_id && (
                    <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                      ↳ em resposta a {c.parent_comment_id}
                    </span>
                  )}
                  {c.is_spoiler && <StatusLabel label="SPOILER" variant="warn" />}
                  <StatusLabel
                    label={c.status}
                    variant={
                      c.status === 'VISIBLE'
                        ? 'ok'
                        : c.status === 'HIDDEN'
                          ? 'warn'
                          : 'error'
                    }
                  />
                </div>
                <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                  {new Date(c.created_at).toLocaleString('pt-BR')}
                </span>
              </div>

              <p className="text-[var(--color-text)] leading-relaxed">{c.content}</p>
              {c.moderation_note && (
                <p className="text-[11px] text-[var(--color-text-muted)] italic">Nota: {c.moderation_note}</p>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="text"
                  value={modNotes[c.id] ?? ''}
                  onChange={(e) => setModNotes((prev) => ({ ...prev, [c.id]: e.target.value }))}
                  placeholder="Nota de moderação (opcional)"
                  className="flex-1 min-w-[180px] text-xs px-2.5 py-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-[var(--color-text)]"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await yomiFirestore.toggleCommentSpoiler(c.id, !c.is_spoiler);
                    await onReload();
                    toast.success('Marcação de spoiler atualizada.');
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--color-border-strong)] hover:border-amber-400 text-[var(--color-text)] cursor-pointer"
                >
                  {c.is_spoiler ? 'Remover spoiler' : 'Marcar spoiler'}
                </button>
                {c.status === 'VISIBLE' ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await yomiFirestore.moderateComment(c.id, 'HIDDEN', modNotes[c.id]);
                      await onReload();
                      toast.success('Comentário ocultado.');
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-amber-500/40 text-amber-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <EyeOff size={12} /> Ocultar
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      await yomiFirestore.moderateComment(c.id, 'VISIBLE', modNotes[c.id]);
                      await onReload();
                      toast.success('Comentário restaurado.');
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-emerald-500/40 text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Eye size={12} /> Restaurar
                  </button>
                )}
                <DeleteButton
                  label="Excluir"
                  onConfirm={async () => {
                    await yomiFirestore.deleteComment(c.id);
                    await onReload();
                    toast.success('Comentário excluído.');
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
