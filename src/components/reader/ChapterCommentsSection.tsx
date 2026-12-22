import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  CornerDownRight,
  Eye,
  EyeOff,
  Flag,
  Heart,
  MessageSquare,
  Pencil,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { CommentItem } from '../../types';
import { FirestoreCursor, yomiFirestore } from '../../services/yomiFirestore';
import { isShowcaseId } from '../../data/showcaseCatalog';
import { useAuth } from '../../hooks/useAuth';
import { useAppSettings } from '../../hooks/useAppSettings';
import { containsProfanity } from '../../data/profanity';
import { toast } from '../ui/toaster';

interface ChapterCommentsSectionProps {
  seriesId: string;
  chapterId?: string | null;
  title?: string;
  placeholder?: string;
  inDrawer?: boolean;
  onRequireAuth?: () => void;
}

const DEMO_COMMENTS_KEY = 'nanquim_demo_comments_v1';
const DEMO_LIKES_KEY = 'nanquim_demo_comment_likes_v1';
const PAGE_SIZE = 20;

function readDemoComments(): CommentItem[] {
  try {
    const raw = localStorage.getItem(DEMO_COMMENTS_KEY);
    return raw ? (JSON.parse(raw) as CommentItem[]) : [];
  } catch {
    return [];
  }
}

function writeDemoComments(list: CommentItem[]): void {
  try {
    localStorage.setItem(DEMO_COMMENTS_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

function readDemoLikes(uid: string): Set<string> {
  try {
    const raw = localStorage.getItem(DEMO_LIKES_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string[]>) : {};
    return new Set(map[uid] || []);
  } catch {
    return new Set();
  }
}

function writeDemoLikes(uid: string, liked: Set<string>): void {
  try {
    const raw = localStorage.getItem(DEMO_LIKES_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string[]>) : {};
    map[uid] = Array.from(liked);
    localStorage.setItem(DEMO_LIKES_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const min = Math.floor(diffMs / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `${min} min`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d`;
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

export const ChapterCommentsSection: React.FC<ChapterCommentsSectionProps> = ({
  seriesId,
  chapterId = null,
  title,
  placeholder,
  inDrawer = false,
  onRequireAuth,
}) => {
  const { user, profile, isVisitor, canModerate } = useAuth();
  const { settings: appSettings } = useAppSettings();
  const commentsEnabled = appSettings.comments_enabled !== false;
  const isDemo = isShowcaseId(seriesId) || (chapterId ? isShowcaseId(chapterId) : false);
  const normalizedChapterId = chapterId || null;

  const [sortBy, setSortBy] = useState<'RECENT' | 'TOP'>('RECENT');
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [cursor, setCursor] = useState<FirestoreCursor>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [revealedSpoilers, setRevealedSpoilers] = useState<Set<string>>(new Set());

  // Composer state
  const [text, setText] = useState('');
  const [isSpoiler, setIsSpoiler] = useState(false);
  const [sending, setSending] = useState(false);

  // Replies state (1-level)
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replySpoiler, setReplySpoiler] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [expandedReplies, setExpandedReplies] = useState<Record<string, CommentItem[]>>({});
  const [loadingRepliesId, setLoadingRepliesId] = useState<string | null>(null);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [editSpoiler, setEditSpoiler] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  // Report popover state
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');

  // In-flight locks against double-click races
  const likingIdsRef = useRef<Set<string>>(new Set());
  const loadSeqRef = useRef(0);

  const effectiveUid = user?.uid || 'demo_local_session';

  // Reset transient UI state whenever scope changes
  useEffect(() => {
    setExpandedReplies({});
    setReplyingToId(null);
    setReplyText('');
    setReplySpoiler(false);
    setEditingId(null);
    setReportingId(null);
    setReportReason('');
    setRevealedSpoilers(new Set());
  }, [seriesId, normalizedChapterId]);

  const loadInitial = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    try {
      if (isDemo) {
        const all = readDemoComments().filter(
          (c) =>
            c.series_id === seriesId &&
            (c.chapter_id || null) === normalizedChapterId &&
            !c.parent_comment_id &&
            (canModerate ||
              c.status === 'VISIBLE' ||
              (c.status === 'DELETED' && (c.reply_count || 0) > 0)),
        );
        const sorted = all.sort((a, b) =>
          sortBy === 'TOP'
            ? (b.likes_count || 0) - (a.likes_count || 0) ||
              b.created_at.localeCompare(a.created_at) ||
              b.id.localeCompare(a.id)
            : b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id),
        );
        if (seq !== loadSeqRef.current) return;
        setComments(sorted.slice(0, PAGE_SIZE));
        setHasMore(sorted.length > PAGE_SIZE);
        setCursor(null);
        setLikedIds(readDemoLikes(effectiveUid));
        return;
      }

      const [page, likes] = await Promise.all([
        yomiFirestore.listCommentsPage({
          seriesId,
          chapterId: normalizedChapterId,
          parentCommentId: null,
          includeModerated: canModerate,
          sortBy,
          pageSize: PAGE_SIZE,
          cursor: null,
        }),
        yomiFirestore.listUserCommentLikes(),
      ]);
      if (seq !== loadSeqRef.current) return;
      setComments(page.items);
      setCursor(page.lastDoc);
      setHasMore(page.hasMore);
      setLikedIds(likes);
    } catch {
      if (seq !== loadSeqRef.current) return;
      setComments([]);
      setHasMore(false);
      setCursor(null);
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  }, [seriesId, normalizedChapterId, sortBy, canModerate, isDemo, effectiveUid]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      if (isDemo) {
        const all = readDemoComments()
          .filter(
            (c) =>
              c.series_id === seriesId &&
              (c.chapter_id || null) === normalizedChapterId &&
              !c.parent_comment_id &&
              (canModerate ||
                c.status === 'VISIBLE' ||
                (c.status === 'DELETED' && (c.reply_count || 0) > 0)),
          )
          .sort((a, b) =>
            sortBy === 'TOP'
              ? (b.likes_count || 0) - (a.likes_count || 0) ||
                b.created_at.localeCompare(a.created_at) ||
                b.id.localeCompare(a.id)
              : b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id),
          );
        const nextSlice = all.slice(0, comments.length + PAGE_SIZE);
        setComments(nextSlice);
        setHasMore(nextSlice.length < all.length);
        return;
      }
      if (!cursor) return;
      const page = await yomiFirestore.listCommentsPage({
        seriesId,
        chapterId: normalizedChapterId,
        parentCommentId: null,
        includeModerated: canModerate,
        sortBy,
        pageSize: PAGE_SIZE,
        cursor,
      });
      setComments((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        return [...prev, ...page.items.filter((c) => !seen.has(c.id))];
      });
      setCursor(page.lastDoc);
      setHasMore(page.hasMore);
    } catch {
      toast.error('Não foi possível carregar mais comentários.');
    } finally {
      setLoadingMore(false);
    }
  };

  const ensureAuthenticated = (notice: string): boolean => {
    if (isDemo) {
      return true;
    }
    if (isVisitor || !user || !profile) {
      onRequireAuth?.();
      toast.info(notice);
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentsEnabled) {
      toast.info('Novos comentários estão temporariamente pausados pela moderação.');
      return;
    }
    if (!ensureAuthenticated('Entre com sua conta Google para comentar.')) return;
    const content = text.trim();
    if (!content) return;
    if (containsProfanity(content)) {
      toast.warning('Revise o conteúdo antes de publicar.');
      return;
    }

    setSending(true);
    try {
      if (isDemo) {
        const newComment: CommentItem = {
          id: `demo_cmt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          series_id: seriesId,
          chapter_id: normalizedChapterId,
          parent_comment_id: null,
          user_id: effectiveUid,
          username: profile?.username || 'leitor_demo',
          user_avatar: profile?.avatar_url || '',
          content,
          is_spoiler: isSpoiler,
          status: 'VISIBLE',
          likes_count: 0,
          reply_count: 0,
          created_at: new Date().toISOString(),
        };
        writeDemoComments([newComment, ...readDemoComments()]);
        setComments((prev) => [newComment, ...prev]);
        setText('');
        setIsSpoiler(false);
        toast.success('Comentário salvo localmente na obra de demonstração.');
        return;
      }

      const created = await yomiFirestore.createComment({
        seriesId,
        chapterId: normalizedChapterId,
        parentCommentId: null,
        username: profile!.username,
        userAvatar: profile!.avatar_url,
        content,
        isSpoiler,
      });
      setComments((prev) => [created, ...prev]);
      setText('');
      setIsSpoiler(false);
      toast.success('Comentário publicado.');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao comentar.');
    } finally {
      setSending(false);
    }
  };

  const loadReplies = async (parentId: string, forceRefresh = false) => {
    if (!forceRefresh && expandedReplies[parentId]) {
      setExpandedReplies((prev) => {
        const next = { ...prev };
        delete next[parentId];
        return next;
      });
      return;
    }
    setLoadingRepliesId(parentId);
    try {
      if (isDemo) {
        const list = readDemoComments()
          .filter(
            (c) =>
              c.series_id === seriesId &&
              (c.chapter_id || null) === normalizedChapterId &&
              c.parent_comment_id === parentId &&
              (canModerate || c.status === 'VISIBLE'),
          )
          .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
        setExpandedReplies((prev) => ({ ...prev, [parentId]: list }));
        return;
      }
      const list = await yomiFirestore.listCommentReplies(parentId, canModerate);
      setExpandedReplies((prev) => ({ ...prev, [parentId]: list }));
    } catch {
      toast.error('Erro ao carregar respostas.');
    } finally {
      setLoadingRepliesId(null);
    }
  };

  const handleSubmitReply = async (parentId: string) => {
    if (!commentsEnabled) {
      toast.info('Novas respostas estão temporariamente pausadas pela moderação.');
      return;
    }
    if (!ensureAuthenticated('Entre com sua conta Google para responder.')) return;
    const content = replyText.trim();
    if (!content) return;
    if (containsProfanity(content)) {
      toast.warning('Revise o conteúdo antes de responder.');
      return;
    }
    setSendingReply(true);
    try {
      if (isDemo) {
        const reply: CommentItem = {
          id: `demo_rpl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          series_id: seriesId,
          chapter_id: normalizedChapterId,
          parent_comment_id: parentId,
          user_id: effectiveUid,
          username: profile?.username || 'leitor_demo',
          user_avatar: profile?.avatar_url || '',
          content,
          is_spoiler: replySpoiler,
          status: 'VISIBLE',
          likes_count: 0,
          reply_count: 0,
          created_at: new Date().toISOString(),
        };
        const all = readDemoComments().map((c) =>
          c.id === parentId ? { ...c, reply_count: (c.reply_count || 0) + 1 } : c,
        );
        writeDemoComments([...all, reply]);
        setComments((prev) =>
          prev.map((c) =>
            c.id === parentId ? { ...c, reply_count: (c.reply_count || 0) + 1 } : c,
          ),
        );
        setExpandedReplies((prev) => ({
          ...prev,
          [parentId]: [...(prev[parentId] || []), reply],
        }));
      } else {
        const created = await yomiFirestore.createComment({
          seriesId,
          chapterId: normalizedChapterId,
          parentCommentId: parentId,
          username: profile!.username,
          userAvatar: profile!.avatar_url,
          content,
          isSpoiler: replySpoiler,
        });
        setComments((prev) =>
          prev.map((c) =>
            c.id === parentId ? { ...c, reply_count: (c.reply_count || 0) + 1 } : c,
          ),
        );
        setExpandedReplies((prev) => ({
          ...prev,
          [parentId]: [...(prev[parentId] || []), created],
        }));
      }
      setReplyText('');
      setReplySpoiler(false);
      setReplyingToId(null);
      toast.success('Resposta publicada.');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao responder.');
    } finally {
      setSendingReply(false);
    }
  };

  const handleToggleLike = async (cmt: CommentItem, parentId?: string | null) => {
    if (!ensureAuthenticated('Entre com sua conta Google para curtir comentários.')) return;
    if (likingIdsRef.current.has(cmt.id)) return;
    likingIdsRef.current.add(cmt.id);
    const currentlyLiked = likedIds.has(cmt.id);
    const optimisticDelta = currentlyLiked ? -1 : 1;

    const patchLikes = (liked: boolean, count: number) => {
      setLikedIds((prev) => {
        const next = new Set(prev);
        if (liked) next.add(cmt.id);
        else next.delete(cmt.id);
        return next;
      });
      if (parentId) {
        setExpandedReplies((prev) => ({
          ...prev,
          [parentId]: (prev[parentId] || []).map((r) =>
            r.id === cmt.id ? { ...r, likes_count: count } : r,
          ),
        }));
      } else {
        setComments((prev) =>
          prev.map((c) => (c.id === cmt.id ? { ...c, likes_count: count } : c)),
        );
      }
    };

    const nextOptimisticCount = Math.max(0, (cmt.likes_count || 0) + optimisticDelta);
    patchLikes(!currentlyLiked, nextOptimisticCount);

    try {
      if (isDemo) {
        const nextLikedSet = readDemoLikes(effectiveUid);
        if (currentlyLiked) nextLikedSet.delete(cmt.id);
        else nextLikedSet.add(cmt.id);
        writeDemoLikes(effectiveUid, nextLikedSet);
        const all = readDemoComments().map((item) =>
          item.id === cmt.id ? { ...item, likes_count: nextOptimisticCount } : item,
        );
        writeDemoComments(all);
        return;
      }
      const res = await yomiFirestore.toggleCommentLike(cmt.id);
      patchLikes(res.liked, res.likesCount);
    } catch {
      patchLikes(currentlyLiked, cmt.likes_count || 0);
      toast.error('Não foi possível registrar sua curtida.');
    } finally {
      likingIdsRef.current.delete(cmt.id);
    }
  };

  const handleSaveEdit = async (cmt: CommentItem, parentId?: string | null) => {
    const clean = editDraft.trim();
    if (!clean) return;
    if (containsProfanity(clean)) {
      toast.warning('Revise o conteúdo antes de salvar.');
      return;
    }
    setSavingEdit(true);
    try {
      if (isDemo) {
        const all = readDemoComments().map((item) =>
          item.id === cmt.id
            ? { ...item, content: clean, is_spoiler: editSpoiler, updated_at: new Date().toISOString() }
            : item,
        );
        writeDemoComments(all);
      } else {
        await yomiFirestore.updateOwnComment(cmt.id, clean, editSpoiler);
      }
      const patchItem = (item: CommentItem) =>
        item.id === cmt.id
          ? { ...item, content: clean, is_spoiler: editSpoiler, updated_at: new Date().toISOString() }
          : item;
      if (parentId) {
        setExpandedReplies((prev) => ({
          ...prev,
          [parentId]: (prev[parentId] || []).map(patchItem),
        }));
      } else {
        setComments((prev) => prev.map(patchItem));
      }
      setEditingId(null);
      toast.success('Comentário atualizado.');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao editar comentário.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (cmt: CommentItem, parentId?: string | null) => {
    try {
      let softDeleted = false;
      if (isDemo) {
        const currentAll = readDemoComments();
        const hasReplies = !parentId && currentAll.some((item) => item.parent_comment_id === cmt.id);
        if (hasReplies) {
          softDeleted = true;
          const all = currentAll.map((item) =>
            item.id === cmt.id
              ? {
                  ...item,
                  content: '[Comentário removido]',
                  is_spoiler: false,
                  status: 'DELETED' as const,
                  updated_at: new Date().toISOString(),
                }
              : item,
          );
          writeDemoComments(all);
        } else {
          const all = currentAll
            .filter((item) => item.id !== cmt.id)
            .map((item) =>
              parentId && item.id === parentId
                ? { ...item, reply_count: Math.max(0, (item.reply_count || 0) - 1) }
                : item,
            );
          writeDemoComments(all);
        }
        const nextLikedSet = readDemoLikes(effectiveUid);
        if (nextLikedSet.delete(cmt.id)) {
          writeDemoLikes(effectiveUid, nextLikedSet);
        }
      } else {
        const outcome = await yomiFirestore.deleteComment(cmt.id, parentId);
        if (outcome === 'NOOP') {
          toast.info('Este comentário já havia sido removido.');
          return;
        }
        softDeleted = outcome === 'SOFT_DELETED';
      }

      if (softDeleted) {
        setComments((prev) =>
          prev.map((c) =>
            c.id === cmt.id
              ? {
                  ...c,
                  content: '[Comentário removido]',
                  is_spoiler: false,
                  status: 'DELETED',
                  updated_at: new Date().toISOString(),
                }
              : c,
          ),
        );
      } else if (parentId) {
        setExpandedReplies((prev) => ({
          ...prev,
          [parentId]: (prev[parentId] || []).filter((r) => r.id !== cmt.id),
        }));
        setComments((prev) =>
          prev.map((c) =>
            c.id === parentId
              ? { ...c, reply_count: Math.max(0, (c.reply_count || 0) - 1) }
              : c,
          ),
        );
      } else {
        setComments((prev) => prev.filter((c) => c.id !== cmt.id));
        setExpandedReplies((prev) => {
          if (!(cmt.id in prev)) return prev;
          const next = { ...prev };
          delete next[cmt.id];
          return next;
        });
      }
      setLikedIds((prev) => {
        if (!prev.has(cmt.id)) return prev;
        const next = new Set(prev);
        next.delete(cmt.id);
        return next;
      });
      setRevealedSpoilers((prev) => {
        if (!prev.has(cmt.id)) return prev;
        const next = new Set(prev);
        next.delete(cmt.id);
        return next;
      });
      toast.success(softDeleted ? 'Comentário removido (respostas preservadas).' : 'Comentário removido.');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao excluir comentário.');
    }
  };

  const handleModerate = async (cmt: CommentItem, parentId?: string | null) => {
    const nextStatus: CommentItem['status'] = cmt.status === 'HIDDEN' ? 'VISIBLE' : 'HIDDEN';
    try {
      if (isDemo) {
        const all = readDemoComments().map((item) =>
          item.id === cmt.id ? { ...item, status: nextStatus } : item,
        );
        writeDemoComments(all);
      } else {
        await yomiFirestore.moderateComment(cmt.id, nextStatus);
      }
      const patch = (item: CommentItem) =>
        item.id === cmt.id ? { ...item, status: nextStatus as CommentItem['status'] } : item;
      if (parentId) {
        setExpandedReplies((prev) => ({
          ...prev,
          [parentId]: (prev[parentId] || []).map(patch),
        }));
      } else {
        setComments((prev) => prev.map(patch));
      }
      toast.success(nextStatus === 'HIDDEN' ? 'Comentário ocultado.' : 'Comentário reexibido.');
    } catch {
      toast.error('Erro ao moderar comentário.');
    }
  };

  const handleSendReport = async (cmt: CommentItem) => {
    if (isDemo) {
      setReportingId(null);
      setReportReason('');
      toast.info('Obra de demonstração: sinalizações não são enviadas para a moderação real.');
      return;
    }
    if (!ensureAuthenticated('Entre com sua conta Google para sinalizar comentários.')) return;
    const reason = reportReason.trim() || 'Conteúdo sinalizado na discussão';
    try {
      await yomiFirestore.createReport({
        reporterUsername: profile!.username,
        targetType: 'COMMENT',
        targetId: cmt.id,
        seriesId,
        reason: reason.slice(0, 500),
      });
      setReportingId(null);
      setReportReason('');
      toast.success('Sinalização enviada para moderação.');
    } catch {
      toast.error('Erro ao enviar denúncia.');
    }
  };

  const toggleRevealSpoiler = (id: string) => {
    setRevealedSpoilers((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderComment = (cmt: CommentItem, isReply = false, parentId?: string | null) => {
    const isLiked = likedIds.has(cmt.id);
    const isAuthor = Boolean(
      (isDemo && !user?.uid && cmt.user_id === 'demo_local_session') ||
        (user?.uid && cmt.user_id === user.uid),
    );
    const isDeleted = cmt.status === 'DELETED';
    const isSpoilerHidden = !isDeleted && cmt.is_spoiler && !revealedSpoilers.has(cmt.id);
    const isEditing = editingId === cmt.id;
    const isReporting = reportingId === cmt.id;
    const replies = expandedReplies[cmt.id];
    const replyCount = cmt.reply_count || 0;

    return (
      <article
        key={cmt.id}
        className={`${isReply ? 'pt-3 pl-4 border-l border-[var(--color-border-strong)]' : 'py-5 border-b border-[var(--color-border)]'} ${
          cmt.status !== 'VISIBLE' ? 'opacity-60' : ''
        }`}
      >
        <div className="flex items-start gap-3">
          {!isDeleted || canModerate ? (
            cmt.user_avatar ? (
              <img
                src={cmt.user_avatar}
                alt={cmt.username}
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-full object-cover shrink-0 mt-0.5"
              />
            ) : (
              <div className="w-7 h-7 rounded-full bg-[var(--color-surface-soft)] border border-[var(--color-border)] flex items-center justify-center font-mono text-[11px] font-semibold text-[var(--color-text)] shrink-0 mt-0.5">
                {cmt.username[0]?.toUpperCase() || 'N'}
              </div>
            )
          ) : (
            <div
              aria-hidden="true"
              className="w-7 h-7 rounded-full bg-[var(--color-surface-soft)] border border-[var(--color-border)] flex items-center justify-center font-mono text-[11px] text-[var(--color-text-muted)] shrink-0 mt-0.5"
            >
              —
            </div>
          )}

          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className={`text-xs font-mono truncate ${isDeleted && !canModerate ? 'text-[var(--color-text-muted)]' : 'font-semibold text-[var(--color-text)]'}`}>
                  {isDeleted && !canModerate ? 'Autor removido' : `@${cmt.username}`}
                </span>
                <span className="text-[11px] font-mono text-[var(--color-text-muted)]">
                  {formatRelativeDate(cmt.created_at)}
                </span>
                {!isDeleted && cmt.updated_at && cmt.updated_at !== cmt.created_at && (
                  <span className="text-[10px] font-mono text-[var(--color-text-muted)]">
                    editado
                  </span>
                )}
                {cmt.status !== 'VISIBLE' && (!isDeleted || canModerate) && (
                  <span className="text-[10px] font-mono uppercase tracking-wider text-amber-500">
                    {cmt.status}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 text-[var(--color-text-muted)]">
                {isAuthor && cmt.status === 'VISIBLE' && !isEditing && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(cmt.id);
                      setEditDraft(cmt.content);
                      setEditSpoiler(cmt.is_spoiler);
                    }}
                    className="hover:text-[var(--color-text)] cursor-pointer transition-colors"
                    title="Editar comentário"
                  >
                    <Pencil size={12.5} />
                  </button>
                )}
                {!isAuthor && !isDeleted && (
                  <button
                    type="button"
                    onClick={() =>
                      setReportingId((prev) => (prev === cmt.id ? null : cmt.id))
                    }
                    className="hover:text-amber-500 cursor-pointer transition-colors"
                    title="Sinalizar"
                  >
                    <Flag size={12.5} />
                  </button>
                )}
                {canModerate && !isDeleted && (
                  <button
                    type="button"
                    onClick={() => void handleModerate(cmt, parentId)}
                    className="hover:text-amber-500 cursor-pointer transition-colors"
                    title={cmt.status === 'HIDDEN' ? 'Reexibir' : 'Ocultar'}
                  >
                    {cmt.status === 'HIDDEN' ? <Eye size={13} /> : <EyeOff size={13} />}
                  </button>
                )}
                {((isAuthor && !isDeleted) || canModerate) && (
                  <button
                    type="button"
                    onClick={() => void handleDelete(cmt, parentId)}
                    className="hover:text-rose-500 cursor-pointer transition-colors"
                    title="Excluir"
                  >
                    <Trash2 size={12.5} />
                  </button>
                )}
              </div>
            </div>

            {isEditing ? (
              <div className="space-y-2.5 pt-1">
                <textarea
                  rows={2}
                  value={editDraft}
                  onChange={(e) => setEditDraft(e.target.value)}
                  maxLength={1000}
                  className="w-full text-xs p-2.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)] resize-none"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--color-text-muted)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editSpoiler}
                      onChange={(e) => setEditSpoiler(e.target.checked)}
                      className="accent-[var(--color-primary)]"
                    />
                    Contém spoiler
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="text-[11px] text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer px-2 py-1"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={savingEdit || !editDraft.trim()}
                      onClick={() => void handleSaveEdit(cmt, parentId)}
                      className="text-[11px] font-semibold px-3 py-1 rounded-md bg-[var(--color-primary)] text-white cursor-pointer disabled:opacity-50"
                    >
                      {savingEdit ? 'Salvando...' : 'Salvar'}
                    </button>
                  </div>
                </div>
              </div>
            ) : isDeleted ? (
              <p className="text-xs italic font-mono text-[var(--color-text-muted)] py-1">
                Comentário removido.
              </p>
            ) : isSpoilerHidden ? (
              <div className="py-2 flex items-center justify-between gap-3 border-y border-dashed border-[var(--color-border-strong)]">
                <span className="text-xs font-mono text-amber-600 dark:text-amber-400">
                  Conteúdo marcado como spoiler
                </span>
                <button
                  type="button"
                  onClick={() => toggleRevealSpoiler(cmt.id)}
                  className="text-[11px] font-medium text-[var(--color-text)] underline underline-offset-4 hover:text-[var(--color-primary)] cursor-pointer"
                >
                  Revelar spoiler
                </button>
              </div>
            ) : (
              <div className="space-y-1">
                {cmt.is_spoiler && (
                  <button
                    type="button"
                    onClick={() => toggleRevealSpoiler(cmt.id)}
                    className="text-[10px] font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                  >
                    Spoiler · Ocultar
                  </button>
                )}
                <p className="text-sm leading-relaxed text-[var(--color-text)] whitespace-pre-wrap break-words">
                  {cmt.content}
                </p>
              </div>
            )}

            {isReporting && (
              <div className="pt-2 flex items-center gap-2">
                <input
                  type="text"
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  placeholder="Motivo da sinalização..."
                  maxLength={200}
                  className="flex-1 text-xs px-2.5 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)]"
                />
                <button
                  type="button"
                  onClick={() => void handleSendReport(cmt)}
                  className="text-[11px] font-semibold px-3 py-1.5 rounded-lg bg-amber-600 text-white cursor-pointer"
                >
                  Enviar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReportingId(null);
                    setReportReason('');
                  }}
                  aria-label="Cancelar denúncia"
                  className="p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
                >
                  <X size={13} />
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-0.5 text-[11px] font-mono text-[var(--color-text-muted)]">
              {!isDeleted && (
                <button
                  type="button"
                  onClick={() => void handleToggleLike(cmt, parentId)}
                  className={`inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    isLiked
                      ? 'text-[var(--color-primary)] font-semibold'
                      : 'hover:text-[var(--color-text)]'
                  }`}
                >
                  <Heart size={13} className={isLiked ? 'fill-current' : ''} />
                  <span>{cmt.likes_count || 0}</span>
                </button>
              )}

              {!isReply && cmt.status === 'VISIBLE' && commentsEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    if (!ensureAuthenticated('Entre com sua conta Google para responder.')) return;
                    setReplyingToId((prev) => (prev === cmt.id ? null : cmt.id));
                    setReplyText('');
                    setReplySpoiler(false);
                  }}
                  className="inline-flex items-center gap-1 hover:text-[var(--color-text)] cursor-pointer transition-colors"
                >
                  <CornerDownRight size={13} />
                  <span>Responder</span>
                </button>
              )}

              {!isReply && replyCount > 0 && (
                <button
                  type="button"
                  onClick={() => void loadReplies(cmt.id)}
                  className="inline-flex items-center gap-1 text-[var(--color-text)] hover:text-[var(--color-primary)] cursor-pointer transition-colors"
                >
                  {replies ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  <span>
                    {loadingRepliesId === cmt.id
                      ? 'Carregando...'
                      : replies
                        ? 'Ocultar respostas'
                        : `${replyCount} ${replyCount === 1 ? 'resposta' : 'respostas'}`}
                  </span>
                </button>
              )}
            </div>

            {!isReply && replyingToId === cmt.id && (
              <div className="pt-3 pl-3 border-l border-[var(--color-primary)]/40 space-y-2">
                <textarea
                  rows={2}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Responder a @${cmt.username}...`}
                  maxLength={1000}
                  className="w-full text-xs p-2.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-background)] text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)] resize-none"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--color-text-muted)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={replySpoiler}
                      onChange={(e) => setReplySpoiler(e.target.checked)}
                      className="accent-[var(--color-primary)]"
                    />
                    Spoiler
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setReplyingToId(null)}
                      className="text-[11px] text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer px-2 py-1"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={sendingReply || !replyText.trim()}
                      onClick={() => void handleSubmitReply(cmt.id)}
                      className="text-[11px] font-semibold px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Send size={11} />
                      {sendingReply ? 'Enviando...' : 'Responder'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {!isReply && replies && replies.length > 0 && (
              <div className="pt-2 space-y-3">
                {replies.map((reply) => renderComment(reply, true, cmt.id))}
              </div>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <section
      className={
        inDrawer
          ? 'w-full space-y-5'
          : 'w-full max-w-4xl mx-auto py-8 space-y-6 border-t border-[var(--color-border)]'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-display text-xl font-semibold text-[var(--color-text)] flex items-center gap-2">
          <MessageSquare size={18} className="text-[var(--color-primary)]" />
          <span>{title || (normalizedChapterId ? 'Discussão do Capítulo' : 'Discussão da Obra')}</span>
          <span className="font-mono text-xs font-normal text-[var(--color-text-muted)]">
            {comments.length}
            {hasMore ? '+' : ''}
          </span>
        </h3>

        <div className="flex items-center gap-4 text-xs font-mono">
          {(['RECENT', 'TOP'] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setSortBy(option)}
              className={`pb-1 border-b transition-colors cursor-pointer ${
                sortBy === option
                  ? 'text-[var(--color-text)] border-[var(--color-primary)] font-semibold'
                  : 'text-[var(--color-text-muted)] border-transparent hover:text-[var(--color-text)]'
              }`}
            >
              {option === 'RECENT' ? 'Recentes' : 'Melhores'}
            </button>
          ))}
        </div>
      </div>

      {commentsEnabled ? (
      <form onSubmit={handleSubmit} className="space-y-3 pb-5 border-b border-[var(--color-border)]">
        <textarea
          rows={inDrawer ? 2 : 3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            placeholder ||
            (normalizedChapterId
              ? 'Compartilhe o que achou deste capítulo...'
              : 'Compartilhe suas impressões gerais sobre a obra...')
          }
          maxLength={1000}
          className="w-full text-sm p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-[var(--color-primary)] resize-none transition-colors"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--color-text-muted)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isSpoiler}
                onChange={(e) => setIsSpoiler(e.target.checked)}
                className="accent-[var(--color-primary)]"
              />
              Marcar como spoiler
            </label>
            {isDemo && (
              <span className="text-[10px] font-mono text-[var(--color-text-muted)]">
                Modo demonstração — salvo apenas neste navegador, não enviado ao servidor
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={sending || !text.trim()}
            className="btn-yomi-primary h-9 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Send size={13} />
            {sending ? 'Publicando...' : 'Publicar'}
          </button>
        </div>
      </form>
      ) : (
        <div className="p-4 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-xs text-[var(--color-text-muted)]">
          Os comentários e respostas estão temporariamente pausados pela equipe editorial. As discussões anteriores continuam visíveis abaixo.
        </div>
      )}

      {loading ? (
        <div className="py-8 text-xs font-mono text-[var(--color-text-muted)]">
          Carregando comentários...
        </div>
      ) : comments.length === 0 ? (
        <div className="py-8 text-sm text-[var(--color-text-muted)]">
          {normalizedChapterId
            ? 'Nenhum comentário neste capítulo ainda. Inicie a conversa.'
            : 'Nenhum comentário geral sobre esta obra ainda. Seja o primeiro a opinar.'}
        </div>
      ) : (
        <div>
          {comments.map((cmt) => renderComment(cmt))}

          {hasMore && (
            <div className="pt-5">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void handleLoadMore()}
                className="h-9 px-4 rounded-lg border border-[var(--color-border-strong)] hover:border-[var(--color-primary)] text-xs font-mono text-[var(--color-text)] cursor-pointer transition-colors disabled:opacity-50"
              >
                {loadingMore ? 'Carregando...' : 'Carregar mais comentários'}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
