import React, { useCallback, useEffect, useState } from 'react';
import { MessageSquare, Send, Flag, EyeOff, Trash2 } from 'lucide-react';
import { CommentItem } from '../../types';
import { yomiFirestore } from '../../services/yomiFirestore';
import { useAuth } from '../../hooks/useAuth';
import { containsProfanity } from '../../data/profanity';
import { toast } from '../ui/toaster';

interface ChapterCommentsSectionProps {
  seriesId: string;
  chapterId: string;
  onRequireAuth?: () => void;
}

export const ChapterCommentsSection: React.FC<ChapterCommentsSectionProps> = ({
  seriesId,
  chapterId,
  onRequireAuth,
}) => {
  const { user, profile, isVisitor, canModerate } = useAuth();
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [text, setText] = useState('');
  const [isSpoiler, setIsSpoiler] = useState(false);
  const [sending, setSending] = useState(false);

  const loadComments = useCallback(async () => {
    try {
      const list = await yomiFirestore.listComments(seriesId, chapterId, canModerate);
      setComments(list);
    } catch {
      setComments([]);
    }
  }, [seriesId, chapterId, canModerate]);

  useEffect(() => {
    void loadComments();
  }, [loadComments]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isVisitor || !user || !profile) {
      onRequireAuth?.();
      return;
    }
    if (!text.trim()) return;
    if (containsProfanity(text)) {
      toast.warning('Revise o conteúdo antes de publicar.');
      return;
    }

    setSending(true);
    try {
      await yomiFirestore.createComment({
        seriesId,
        chapterId,
        username: profile.username,
        userAvatar: profile.avatar_url,
        content: text.trim(),
        isSpoiler,
      });
      setText('');
      setIsSpoiler(false);
      await loadComments();
      toast.success('Comentário publicado!');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao comentar.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="max-w-3xl mx-auto w-full px-4 py-8 space-y-5 border-t border-[var(--color-border)]">
      <h3 className="font-display text-lg font-bold flex items-center gap-2">
        <MessageSquare size={18} className="text-[var(--color-primary)]" />
        Discussão do Capítulo ({comments.length})
      </h3>

      <form onSubmit={handleSubmit} className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-3">
        <textarea
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Comente sobre este capítulo..."
          maxLength={1000}
          className="w-full text-xs p-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)] resize-none"
        />
        <div className="flex items-center justify-between">
          <label className="inline-flex items-center gap-2 text-xs text-[var(--color-text-muted)] cursor-pointer">
            <input
              type="checkbox"
              checked={isSpoiler}
              onChange={(e) => setIsSpoiler(e.target.checked)}
              className="accent-[var(--color-primary)]"
            />
            Contém spoiler
          </label>
          <button
            type="submit"
            disabled={sending}
            className="px-4 py-2 rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Send size={13} />
            {sending ? 'Publicando...' : 'Comentar'}
          </button>
        </div>
      </form>

      <div className="space-y-3">
        {comments.length === 0 ? (
          <p className="text-xs text-[var(--color-text-muted)]">
            Nenhum comentário neste capítulo ainda.
          </p>
        ) : (
          comments.map((cmt) => (
            <div
              key={cmt.id}
              className="p-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {cmt.user_avatar ? (
                    <img
                      src={cmt.user_avatar}
                      alt={cmt.username}
                      className="w-7 h-7 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[var(--color-manhwa)] to-[var(--color-primary)] flex items-center justify-center text-[11px] font-bold text-white shrink-0">
                      {cmt.username[0]?.toUpperCase() || 'Y'}
                    </div>
                  )}
                  <span className="text-xs font-mono font-semibold truncate">@{cmt.username}</span>
                  <span className="text-[11px] text-[var(--color-text-muted)]">
                    {new Date(cmt.created_at).toLocaleDateString('pt-BR')}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      if (!profile) return;
                      await yomiFirestore.createReport({
                        reporterUsername: profile.username,
                        targetType: 'COMMENT',
                        targetId: cmt.id,
                        seriesId,
                        reason: 'Comentário sinalizado no leitor',
                      });
                      toast.success('Sinalização enviada.');
                    }}
                    className="text-xs text-[var(--color-text-muted)] hover:text-amber-400 cursor-pointer"
                    title="Denunciar"
                  >
                    <Flag size={13} />
                  </button>
                  {canModerate && (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          await yomiFirestore.moderateComment(
                            cmt.id,
                            cmt.status === 'HIDDEN' ? 'VISIBLE' : 'HIDDEN',
                          );
                          await loadComments();
                        }}
                        className="text-xs text-[var(--color-text-muted)] hover:text-amber-300 cursor-pointer"
                        title="Ocultar"
                      >
                        <EyeOff size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await yomiFirestore.deleteComment(cmt.id);
                          await loadComments();
                        }}
                        className="text-xs text-rose-400 hover:text-rose-300 cursor-pointer"
                        title="Excluir"
                      >
                        <Trash2 size={13} />
                      </button>
                    </>
                  )}
                </div>
              </div>
              <p className="text-xs sm:text-sm leading-relaxed text-[var(--color-text)]">
                {cmt.is_spoiler && (
                  <span className="text-amber-400 font-mono text-[11px] mr-2">[SPOILER]</span>
                )}
                {cmt.content}
              </p>
            </div>
          ))
        )}
      </div>
    </section>
  );
};
