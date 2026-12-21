import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ThumbsUp, Plus, X, Loader2 } from 'lucide-react';
import { SuggestionItem } from '../../types';
import { yomiFirestore } from '../../services/yomiFirestore';
import { useAuth } from '../../hooks/useAuth';
import { EmptyCatalogArt } from '../ui/EmptyCatalogArt';
import { toast } from '../ui/toaster';

interface SuggestionsViewProps {
  onRequireAuth?: () => void;
}

export const SuggestionsView: React.FC<SuggestionsViewProps> = ({ onRequireAuth }) => {
  const { user, profile, isVisitor } = useAuth();
  const prefersReduced = useReducedMotion();
  const [items, setItems] = useState<SuggestionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<SuggestionItem['category']>('OBRA');
  const [submitting, setSubmitting] = useState(false);

  const loadSuggestions = useCallback(async () => {
    setLoading(true);
    try {
      const list = await yomiFirestore.listSuggestions();
      setItems(list);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSuggestions();
  }, [loadSuggestions]);

  const handleOpenCreate = () => {
    if (isVisitor || !user || !profile) {
      onRequireAuth?.();
      return;
    }
    setShowCreateModal(true);
  };

  const handleVote = async (suggestionId: string) => {
    if (isVisitor || !user || !profile) {
      onRequireAuth?.();
      return;
    }
    try {
      await yomiFirestore.voteSuggestion(suggestionId);
      await loadSuggestions();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao registrar voto.');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSubmitting(true);
    try {
      await yomiFirestore.createSuggestion({
        username: profile.username,
        title: title.trim(),
        description: description.trim(),
        category,
      });
      toast.success('Sugestão enviada à equipe editorial!');
      setTitle('');
      setDescription('');
      setShowCreateModal(false);
      await loadSuggestions();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar sugestão.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-7 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--color-border)] pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-wide text-[var(--color-text)]">
              Pedidos &amp; Sugestões
            </h1>
            <span className="font-jp text-xs text-[var(--color-gold)]/75 tracking-[0.2em]">声</span>
          </div>
          <p className="text-xs sm:text-sm text-[var(--color-text-muted)]">
            Solicite novas obras ou melhorias para o NANQUIM e apoie as ideias da comunidade
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="btn-yomi-primary px-5 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer w-fit shrink-0"
        >
          <Plus size={15} />
          Nova Sugestão
        </button>
      </div>

      {loading ? (
        <div className="py-14 flex items-center justify-center text-xs text-[var(--color-text-muted)] gap-2">
          <Loader2 size={16} className="animate-spin text-[var(--color-primary)]" />
          Carregando sugestões...
        </div>
      ) : items.length === 0 ? (
        <EmptyCatalogArt
          title="Nenhuma sugestão registrada"
          description="Envie a primeira proposta de obra ou melhoria para a equipe editorial."
          primaryLabel="Nova Sugestão"
          onPrimaryAction={handleOpenCreate}
        />
      ) : (
        <div className="divide-y divide-[var(--color-border)] border-y border-[var(--color-border)]">
          {items.map((item) => (
            <div
              key={item.id}
              className="py-5 px-2 flex items-start justify-between gap-5 hover:bg-[var(--color-surface-hover)] transition-colors"
            >
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] text-[var(--color-text-muted)]">
                  <span className="text-[var(--color-gold)]">{item.category}</span>
                  <span aria-hidden="true" className="opacity-40">·</span>
                  <span>{item.status}</span>
                  <span aria-hidden="true" className="opacity-40">·</span>
                  <span>@{item.username}</span>
                </div>
                <h3 className="font-display text-xl font-semibold text-[var(--color-text)]">{item.title}</h3>
                <p className="text-xs sm:text-sm text-[var(--color-text-muted)] leading-relaxed max-w-2xl">
                  {item.description}
                </p>
                {item.admin_response && (
                  <div className="mt-2.5 p-3.5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] text-xs max-w-2xl">
                    <span className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--color-gold)] mr-2">
                      Resposta editorial
                    </span>
                    <span className="text-[var(--color-tagline)]">{item.admin_response}</span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => void handleVote(item.id)}
                className={`px-3.5 py-2 rounded-xl border text-xs font-mono font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-all active:scale-95 ${
                  item.voted_by_me
                    ? 'border-[var(--color-primary)]/60 bg-[var(--color-primary)]/14 text-[var(--color-primary)]'
                    : 'border-[var(--color-border-strong)] hover:border-[var(--color-primary)]/60 text-[var(--color-text)]'
                }`}
              >
                <ThumbsUp size={13} />
                {item.votes_count}
              </button>
            </div>
          ))}
        </div>
      )}

      <AnimatePresence>
        {showCreateModal && (
          <motion.div
            key="suggest-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowCreateModal(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          >
            <motion.div
              key="suggest-modal"
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border-strong)] overflow-hidden shadow-2xl"
            >
              <div className="px-6 py-4 border-b border-[var(--color-border)] flex items-center justify-between">
                <h3 className="font-display text-xl font-semibold">Enviar Sugestão ao NANQUIM</h3>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleCreate} className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1.5">
                    Categoria
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as SuggestionItem['category'])}
                    className="w-full text-xs px-3 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)]"
                  >
                    <option value="OBRA">Pedido de Obra</option>
                    <option value="RECURSO">Melhoria do Leitor / Site</option>
                    <option value="CORRECAO">Correção Editorial</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1.5">
                    Título
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={120}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Nome da obra ou sugestão"
                    className="w-full text-xs px-3 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1.5">
                    Detalhes
                  </label>
                  <textarea
                    rows={4}
                    required
                    minLength={5}
                    maxLength={1500}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Descreva o pedido..."
                    className="w-full text-xs p-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] resize-none"
                  />
                </div>

                <div className="flex justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="px-4 py-2 text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-yomi-primary px-5 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? 'Enviando...' : 'Publicar Sugestão'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
