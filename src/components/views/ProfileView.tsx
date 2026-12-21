import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { motion } from 'motion/react';
import {
  BookOpen,
  Bookmark,
  Award,
  Edit3,
  Check,
  LogOut,
  Trophy,
  Pin,
  Timer,
  StickyNote,
  Mail,
  Phone,
  Calendar,
  Camera,
  ImagePlus,
  Trash2,
  Loader2,
  ShieldCheck,
  ArrowRight,
} from 'lucide-react';
import { yomiStorage } from '../../services/storage';
import { yomiFirestore } from '../../services/yomiFirestore';
import {
  UserProfile,
  Collection,
  ReaderDetailedStats,
  Series,
  ReadingProgress,
  OfflineStorageStats,
  Bookmark as UserBookmark,
  PageNote,
  Chapter,
} from '../../types';
import { YomiBadge } from '../ui/YomiBadge';
import { EditorialCover } from '../ui/EditorialCover';
import { OfflineManagerModal } from '../offline/OfflineManagerModal';
import { NotificationSettingsModal } from '../notifications/NotificationSettingsModal';
import { EditProfileModal } from '../profile/EditProfileModal';
import { CreateCollectionModal } from '../profile/CreateCollectionModal';
import { FollowersModal } from '../profile/FollowersModal';
import { useAuth } from '../../hooks/useAuth';
import { Badge, YOMI_BADGES, UserBadgeProgress } from '../../data/badges';
import { BadgeEngine } from '../../services/badgeEngine';
import { BadgeCard } from '../badges/BadgeCard';
import { BadgeDetailModal } from '../profile/BadgeDetailModal';
import { ReferralLinkBox } from '../profile/ReferralLinkBox';
import { ReadingHeatmap } from '../profile/ReadingHeatmap';
import { ReadingStatsCharts } from '../profile/ReadingStatsCharts';
import { compressImageToDataUrl } from '../../utils/imageCompress';
import { toast } from '../ui/toaster';

interface ProfileViewProps {
  onOpenReader: (seriesId: string, chapterId: string, initialPage?: number) => void;
  onNavigateRecommendations?: () => void;
  onSelectSeries?: (seriesId: string) => void;
  onOpenAuthModal?: (notice?: string) => void;
}

type TabType = 'OVERVIEW' | 'BADGES' | 'COLLECTIONS' | 'STATS' | 'BOOKMARKS';

export const ProfileView: React.FC<ProfileViewProps> = ({
  onOpenReader,
  onOpenAuthModal,
}) => {
  const { user, profile, role, isVisitor, isOwnerEmailMatch, signOut, patchProfileLocal } = useAuth();

  const [activeTab, setActiveTab] = useState<TabType>('OVERVIEW');
  const [badgesWithProgress, setBadgesWithProgress] = useState<{ badge: Badge; progress: UserBadgeProgress }[]>([]);
  const [pinnedBadges, setPinnedBadges] = useState<Badge[]>([]);
  const [badgeCategoryFilter, setBadgeCategoryFilter] = useState<string>('ALL');
  const [badgeRarityFilter, setBadgeRarityFilter] = useState<string>('ALL');
  const [selectedBadgeDetail, setSelectedBadgeDetail] = useState<{ badge: Badge; progress: UserBadgeProgress } | null>(null);

  const [allSeries, setAllSeries] = useState<Series[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [stats, setStats] = useState<ReaderDetailedStats | null>(null);
  const [currentlyReading, setCurrentlyReading] = useState<{ progress: ReadingProgress; series: Series; chapter?: Chapter }[]>([]);
  const [completedWorks, setCompletedWorks] = useState<{ series: Series; completedAt?: string }[]>([]);
  const [bookmarks, setBookmarks] = useState<UserBookmark[]>([]);
  const [pageNotes, setPageNotes] = useState<PageNote[]>([]);
  const [currentUserData, setCurrentUserData] = useState<UserProfile>(() => yomiStorage.getCurrentUser());
  const [bookmarkSubTab, setBookmarkSubTab] = useState<'BOOKMARKS' | 'NOTES'>('BOOKMARKS');

  const [showOfflineModal, setShowOfflineModal] = useState<boolean>(false);
  const [showNotificationModal, setShowNotificationModal] = useState<boolean>(false);
  const [, setOfflineStats] = useState<OfflineStorageStats>(yomiStorage.getOfflineStorageStats());

  const [showEditModal, setShowEditModal] = useState<boolean>(false);
  const [showCreateCollectionModal, setShowCreateCollectionModal] = useState<boolean>(false);
  const [showFollowersModal, setShowFollowersModal] = useState<boolean>(false);
  const [uploadingQuickAvatar, setUploadingQuickAvatar] = useState<boolean>(false);
  const [uploadingQuickBanner, setUploadingQuickBanner] = useState<boolean>(false);

  const effectiveUserId = user?.uid || '';

  const handleQuickAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !effectiveUserId) return;
    setUploadingQuickAvatar(true);
    try {
      const url = await yomiFirestore.uploadUserAvatar(file);
      let syncedCloud = true;
      await yomiFirestore.updateOwnAvatar(url).catch(() => {
        syncedCloud = false;
      });
      patchProfileLocal({ avatar_url: url });
      loadData();
      if (syncedCloud) toast.success('Foto de perfil atualizada!');
      else toast.info('Foto salva na nuvem (Storage) e aplicada neste dispositivo.');
    } catch {
      try {
        const localUrl = await compressImageToDataUrl(file, 320, 320, 0.82);
        patchProfileLocal({ avatar_url: localUrl });
        loadData();
        toast.info('Foto aplicada localmente. Publique as regras do Firebase Storage para sincronizar na nuvem.');
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : 'Erro ao carregar foto de perfil.');
      }
    } finally {
      setUploadingQuickAvatar(false);
      e.target.value = '';
    }
  };

  const handleQuickAvatarRemove = async () => {
    if (!effectiveUserId) return;
    setUploadingQuickAvatar(true);
    try {
      await yomiFirestore.updateOwnAvatar('').catch(() => {});
      patchProfileLocal({ avatar_url: '' });
      loadData();
      toast.success('Foto de perfil removida.');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao remover foto de perfil.');
    } finally {
      setUploadingQuickAvatar(false);
    }
  };

  const handleQuickBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !effectiveUserId) return;
    setUploadingQuickBanner(true);
    try {
      const url = await yomiFirestore.uploadUserBanner(file);
      let syncedCloud = true;
      await yomiFirestore.updateOwnBanner(url).catch(() => {
        syncedCloud = false;
      });
      patchProfileLocal({ banner_url: url });
      loadData();
      if (syncedCloud) toast.success('Foto de capa atualizada!');
      else toast.info('Capa salva na nuvem (Storage) e aplicada neste dispositivo.');
    } catch {
      try {
        const localUrl = await compressImageToDataUrl(file, 1280, 480, 0.8);
        patchProfileLocal({ banner_url: localUrl });
        loadData();
        toast.info('Capa aplicada localmente. Publique as regras do Firebase Storage para sincronizar na nuvem.');
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : 'Erro ao carregar foto de capa.');
      }
    } finally {
      setUploadingQuickBanner(false);
      e.target.value = '';
    }
  };

  const handleQuickBannerRemove = async () => {
    if (!effectiveUserId) return;
    setUploadingQuickBanner(true);
    try {
      await yomiFirestore.updateOwnBanner('').catch(() => {});
      patchProfileLocal({ banner_url: '' });
      loadData();
      toast.success('Foto de capa removida.');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao remover foto de capa.');
    } finally {
      setUploadingQuickBanner(false);
    }
  };

  const loadBadges = useCallback(async () => {
    if (!effectiveUserId) {
      setBadgesWithProgress([]);
      setPinnedBadges([]);
      return;
    }
    try {
      const data = await BadgeEngine.getUserBadges(effectiveUserId);
      setBadgesWithProgress(data);
      const pinned = await BadgeEngine.getPinnedBadges(effectiveUserId);
      setPinnedBadges(pinned);
    } catch {
      // ignore
    }
  }, [effectiveUserId]);

  useEffect(() => {
    loadBadges();
  }, [loadBadges]);

  const loadData = useCallback(() => {
    try {
      const loadedSeries = yomiStorage.getSeries();
      setAllSeries(loadedSeries);
      setBookmarks(yomiStorage.getBookmarks());
      setPageNotes(effectiveUserId ? yomiStorage.getPageNotes(undefined, effectiveUserId) : []);
      setCurrentUserData(yomiStorage.getCurrentUser());

      const progresses = effectiveUserId ? yomiStorage.getReadingProgress(undefined, effectiveUserId) : [];
      const inProgress: { progress: ReadingProgress; series: Series; chapter?: Chapter }[] = [];
      const completed: { series: Series; completedAt?: string }[] = [];

      progresses.forEach((p) => {
        const s = loadedSeries.find((item) => item.id === p.series_id);
        if (s) {
          const chap = yomiStorage.getChapterById(p.chapter_id);
          if (p.completed || p.percentage >= 95) {
            if (!completed.some((c) => c.series.id === s.id)) {
              completed.push({ series: s, completedAt: p.last_read_at });
            }
          } else {
            inProgress.push({ progress: p, series: s, chapter: chap });
          }
        }
      });

      setCurrentlyReading(inProgress);
      setCompletedWorks(completed);
      setCollections(effectiveUserId ? yomiStorage.getCollections(effectiveUserId) : []);
      setStats(effectiveUserId ? yomiStorage.getReaderDetailedStats(effectiveUserId) : null);
      setOfflineStats(yomiStorage.getOfflineStorageStats());
    } catch (err) {
      console.error('[ProfileView] Erro ao carregar dados do perfil:', err);
    }
  }, [effectiveUserId]);

  useEffect(() => {
    loadData();
    const unsub = yomiStorage.subscribe(loadData);
    return () => unsub();
  }, [loadData]);

  const handleTogglePin = async (badgeId: string) => {
    if (!effectiveUserId) return;

    const currentlyPinnedIds = badgesWithProgress
      .filter((b) => b.progress.isPinned)
      .map((b) => b.badge.id);

    let nextPinnedIds: string[];
    if (currentlyPinnedIds.includes(badgeId)) {
      nextPinnedIds = currentlyPinnedIds.filter((id) => id !== badgeId);
    } else {
      if (currentlyPinnedIds.length >= 3) {
        toast.warning('Você já fixou o limite máximo de 3 marcas no perfil.');
        return;
      }
      nextPinnedIds = [...currentlyPinnedIds, badgeId];
    }

    await BadgeEngine.setPinnedBadges(effectiveUserId, nextPinnedIds);
    await loadBadges();
  };

  const filteredBadges = useMemo(() => {
    return badgesWithProgress.filter(({ badge }) => {
      if (badgeCategoryFilter !== 'ALL' && badge.category !== badgeCategoryFilter) return false;
      if (badgeRarityFilter !== 'ALL' && badge.rarity !== badgeRarityFilter) return false;
      return true;
    });
  }, [badgesWithProgress, badgeCategoryFilter, badgeRarityFilter]);

  const unlockedCount = badgesWithProgress.filter((i) => i.progress.unlocked).length;
  const exploredGenres = useMemo(
    () => (effectiveUserId ? BadgeEngine.getExploredGenres(effectiveUserId) : []),
    [effectiveUserId, allSeries, currentlyReading, completedWorks],
  );

  if (isVisitor || !user || !profile) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4 text-center space-y-6">
        <div className="w-20 h-20 rounded-3xl bg-[var(--color-primary)]/15 border border-[var(--color-primary)]/35 mx-auto flex items-center justify-center text-[var(--color-primary)] shadow-xl">
          <Trophy size={40} />
        </div>
        <div className="space-y-2">
          <h2 className="font-display text-2xl sm:text-3xl font-bold">Perfil do Leitor NANQUIM</h2>
          <p className="font-sans text-sm text-[var(--color-text-muted)] max-w-md mx-auto leading-relaxed">
            Entre com sua conta Google verificada para salvar seu progresso, notas privadas e conquistas na nuvem.
          </p>
        </div>

        <div className="p-6 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] text-left space-y-4 max-w-md mx-auto shadow-xl">
          <div className="text-xs font-semibold text-[var(--color-primary)] uppercase tracking-wider font-mono">
            Recursos da Conta NANQUIM:
          </div>
          <ul className="text-xs text-[var(--color-text-muted)] space-y-2.5 font-sans">
            <li className="flex items-center gap-2">
              <Check size={14} className="text-emerald-400" />
              Sincronização no Firestore do progresso em cada capítulo
            </li>
            <li className="flex items-center gap-2">
              <Check size={14} className="text-emerald-400" />
              Anotações privadas por página e marcadores sincronizados
            </li>
            <li className="flex items-center gap-2">
              <Check size={14} className="text-emerald-400" />
              Comentários, avaliações e sugestões na comunidade
            </li>
            <li className="flex items-center gap-2">
              <Check size={14} className="text-emerald-400" />
              Desbloqueio de {YOMI_BADGES.length} marcas de leitura, tempo e gêneros
            </li>
          </ul>

          <button
            onClick={() =>
              onOpenAuthModal?.('Entre com sua conta Google para criar seu perfil único e acessar o leitor.')
            }
            className="btn-yomi-primary w-full py-3 rounded-xl font-bold text-xs tracking-wider uppercase flex items-center justify-center gap-2 cursor-pointer mt-2"
          >
            Entrar com Google <ArrowRight size={15} />
          </button>
        </div>
      </div>
    );
  }

  const displayName = profile.full_name || profile.first_name || profile.username;
  const displayUsername = profile.username;
  const avatarUrl =
    profile.avatar_url || (currentUserData.id === effectiveUserId ? currentUserData.avatar_url : '') || '';
  const bannerUrl =
    profile.banner_url || (currentUserData.id === effectiveUserId ? currentUserData.banner_url : '') || '';
  const bio = profile.bio || 'Leitor verificado da plataforma NANQUIM.';

  const totalMinutes = Math.max(
    profile.reading_time_minutes || 0,
    currentUserData.reading_time_minutes || 0,
  );
  const totalSeconds = Math.max(totalMinutes * 60, currentUserData.total_reading_seconds || 0);
  const readingHours = Math.floor(totalSeconds / 3600);
  const readingMinutes = Math.floor((totalSeconds % 3600) / 60);
  const formattedReadingTime =
    readingHours > 0
      ? `${readingHours}h ${readingMinutes}m`
      : totalSeconds >= 60
      ? `${readingMinutes} min`
      : totalSeconds > 0
      ? `${totalSeconds}s`
      : '0 min';

  const chaptersReadReal = Math.max(
    stats?.chapters_read || 0,
    profile.chapters_read_count || 0,
  );

  const joinedFormatted = profile.created_at
    ? new Date(profile.created_at).toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : 'Recente';

  return (
    <div className="space-y-6 pb-20">
      {/* Reader Profile Banner & Header */}
      <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden shadow-xs">
        <div className="relative h-40 sm:h-48 w-full overflow-hidden bg-gradient-to-br from-[var(--color-background)] via-[var(--color-surface-elevated)] to-[var(--color-manhwa)]/45">
          {bannerUrl && (
            <img src={bannerUrl} alt="Banner de Capa" className="w-full h-full object-cover object-center opacity-75" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[var(--color-background)]/90 via-transparent to-transparent" />

          <div className="absolute top-4 left-4 flex items-center gap-2">
            <label
              title={bannerUrl ? 'Alterar foto de capa' : 'Adicionar foto de capa'}
              className="px-3 py-1.5 rounded-xl text-[11px] font-semibold bg-black/65 hover:bg-black/80 text-white border border-white/20 backdrop-blur-md inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              {uploadingQuickBanner ? (
                <Loader2 size={13} className="animate-spin text-[var(--color-primary)]" />
              ) : (
                <ImagePlus size={13} className="text-[var(--color-primary)]" />
              )}
              <span>
                {uploadingQuickBanner
                  ? 'Enviando...'
                  : bannerUrl
                    ? 'Alterar capa'
                    : 'Adicionar capa'}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleQuickBannerUpload}
                disabled={uploadingQuickBanner}
                className="hidden"
              />
            </label>
            {bannerUrl && (
              <button
                type="button"
                onClick={handleQuickBannerRemove}
                disabled={uploadingQuickBanner}
                title="Remover foto de capa"
                className="p-1.5 rounded-xl bg-black/65 hover:bg-rose-600/80 text-white/90 border border-white/20 backdrop-blur-md cursor-pointer transition-colors disabled:opacity-50"
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>

          <div className="absolute top-4 right-4 flex items-center gap-2">
            <span className="px-3 py-1 rounded-full text-[11px] font-mono font-bold tracking-wide uppercase bg-black/60 text-white border border-white/20 backdrop-blur-md flex items-center gap-1.5">
              <ShieldCheck size={12} className="text-[var(--color-primary)]" />
              {profile.status === 'ACTIVE' ? 'Conta Ativa' : profile.status}
            </span>
          </div>
        </div>

        <div className="px-6 pb-6 pt-0 relative">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-14 mb-4">
            <div className="flex flex-col sm:flex-row items-center sm:items-end gap-4 text-center sm:text-left">
              <div className="relative group">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={displayName}
                    className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl object-cover border-4 border-[var(--color-surface)] shadow-md bg-[var(--color-background)]"
                  />
                ) : (
                  <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl border-4 border-[var(--color-surface)] shadow-md bg-gradient-to-br from-[var(--color-purple)] to-[var(--color-primary)] flex items-center justify-center text-white font-display text-3xl font-extrabold">
                    {(displayUsername || displayName || 'Y')[0].toUpperCase()}
                  </div>
                )}
                <label
                  title="Alterar foto de perfil"
                  className="absolute -bottom-1.5 -right-1.5 w-9 h-9 rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] border-2 border-[var(--color-surface)] text-white flex items-center justify-center shadow-lg cursor-pointer transition-colors"
                >
                  {uploadingQuickAvatar ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <Camera size={15} />
                  )}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleQuickAvatarUpload}
                    disabled={uploadingQuickAvatar}
                    className="hidden"
                  />
                </label>
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={handleQuickAvatarRemove}
                    disabled={uploadingQuickAvatar}
                    title="Remover foto de perfil"
                    className="absolute -bottom-1.5 -left-1.5 w-7 h-7 rounded-lg bg-black/75 hover:bg-rose-600/90 border border-white/25 text-white flex items-center justify-center shadow cursor-pointer transition-colors disabled:opacity-50"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>

              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <h1 className="font-display text-2xl font-bold">{displayName}</h1>
                  <YomiBadge variant={role === 'OWNER' || isOwnerEmailMatch ? 'gold' : 'brand'} size="xs">
                    {role === 'OWNER' || isOwnerEmailMatch ? 'PROPRIETÁRIO' : role}
                  </YomiBadge>
                </div>

                <div className="flex items-center justify-center sm:justify-start gap-2 text-xs font-mono text-[var(--color-text-muted)]">
                  <span className="font-semibold text-[var(--color-text)]">@{displayUsername}</span>
                  <span>•</span>
                  <span>Membro NANQUIM</span>
                </div>

                {pinnedBadges.length > 0 && (
                  <div className="flex items-center justify-center sm:justify-start gap-2 pt-1.5 flex-wrap">
                    <span className="text-[10px] font-mono text-[var(--color-text-muted)] uppercase tracking-wider flex items-center gap-1">
                      <Pin size={10} className="text-amber-400" /> Fixadas:
                    </span>
                    {pinnedBadges.map((badge) => (
                      <span
                        key={badge.id}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[11px] font-bold shadow-xs"
                        title={badge.description}
                      >
                        <Award size={12} className="text-amber-400" />
                        {badge.title}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-center sm:justify-end gap-2.5">
              <button
                onClick={() => setShowEditModal(true)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--color-background)] hover:border-[var(--color-primary)] border border-[var(--color-border)] text-[var(--color-text)] transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
              >
                <Edit3 size={14} />
                <span>Editar Perfil</span>
              </button>
              <button
                onClick={() => signOut()}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-400 hover:bg-rose-500/10 border border-rose-500/25 transition-colors flex items-center gap-1.5 cursor-pointer"
                title="Sair da conta"
              >
                <LogOut size={14} />
                <span className="hidden sm:inline">Sair</span>
              </button>
            </div>
          </div>

          {bio && <p className="text-xs text-[var(--color-text-muted)] max-w-2xl mt-3 leading-relaxed">{bio}</p>}

          {/* Dados Reais da Conta (Visíveis apenas para o próprio usuário autenticado) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-4 p-3 rounded-xl bg-[var(--color-background)]/70 border border-[var(--color-border)] text-xs">
            <div className="flex items-center gap-2 text-[var(--color-text-muted)] truncate">
              <Mail size={14} className="text-[var(--color-primary)] shrink-0" />
              <span className="truncate" title={profile.email}>
                {profile.email || user.email}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[var(--color-text-muted)]">
              <Phone size={14} className="text-[var(--color-primary)] shrink-0" />
              <span>{profile.phone || 'Opcional'}</span>
            </div>
            <div className="flex items-center gap-2 text-[var(--color-text-muted)]">
              <Calendar size={14} className="text-[var(--color-primary)] shrink-0" />
              <span>Cadastro em {joinedFormatted}</span>
            </div>
          </div>

          {/* Quick Metrics Bar */}
          <div className="flex flex-wrap items-center gap-6 pt-4 mt-4 border-t border-[var(--color-border)] text-xs">
            <div className="flex items-center gap-1.5 text-[var(--color-text-muted)]">
              <strong className="text-[var(--color-text)] font-mono text-sm">{chaptersReadReal}</strong>
              <span>Capítulos Lidos</span>
            </div>

            <div className="flex items-center gap-1.5 text-[var(--color-text-muted)]">
              <strong className="text-[var(--color-text)] font-mono text-sm">{completedWorks.length}</strong>
              <span>Obras Concluídas</span>
            </div>

            <div className="flex items-center gap-1.5 text-[var(--color-text-muted)]">
              <Timer size={14} className="text-[var(--color-primary)]" />
              <strong className="text-[var(--color-primary)] font-mono text-sm">{formattedReadingTime}</strong>
              <span>Tempo de Leitura</span>
            </div>

            <div className="flex items-center gap-1.5 text-[var(--color-text-muted)]">
              <strong className="text-[var(--color-text)] font-mono text-sm">
                {unlockedCount} / {YOMI_BADGES.length}
              </strong>
              <span>Marcas</span>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center overflow-x-auto border-t border-[var(--color-border)] px-6 scrollbar-none bg-[var(--color-background)]/40 text-xs font-medium">
          {[
            { id: 'OVERVIEW', label: 'Visão Geral' },
            { id: 'BADGES', label: `Marcas & Conquistas (${unlockedCount}/${YOMI_BADGES.length})` },
            { id: 'COLLECTIONS', label: 'Listas & Coleções' },
            { id: 'STATS', label: 'Estatísticas' },
            { id: 'BOOKMARKS', label: `Marcadores & Notas (${bookmarks.length + pageNotes.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as TabType)}
              className={`py-3.5 px-4 font-sans whitespace-nowrap transition-colors relative cursor-pointer ${
                activeTab === tab.id
                  ? 'text-[var(--color-text)] font-semibold'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              {tab.label}
              {activeTab === tab.id && (
                <motion.span
                  layoutId="profile-active-tab-line"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-[var(--color-primary)] rounded-full"
                />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* TAB CONTENT: 1. OVERVIEW */}
      {activeTab === 'OVERVIEW' && (
        <div className="space-y-6">
          <ReadingHeatmap />
          <ReadingStatsCharts
            userId={effectiveUserId}
            allSeries={allSeries}
            totalMinutes={totalMinutes}
          />
          <ReferralLinkBox username={displayUsername} />

          <div className="space-y-3">
            <h3 className="font-display text-lg font-bold flex items-center gap-2">
              <BookOpen size={18} className="text-[var(--color-primary)]" />
              Lendo Atualmente
            </h3>

            {currentlyReading.length === 0 ? (
              <div className="p-8 text-center rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)] text-sm font-sans">
                Você ainda não tem leituras em andamento. Explore o catálogo para começar!
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {currentlyReading.slice(0, 6).map(({ progress, series, chapter }) => (
                  <div
                    key={series.id}
                    onClick={() => onOpenReader(series.id, progress.chapter_id, progress.page)}
                    className="p-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-primary)]/50 transition-all cursor-pointer flex gap-3 group shadow-2xs"
                  >
                    <div className="w-14 h-20 rounded-lg overflow-hidden shrink-0 border border-[var(--color-border)]">
                      <EditorialCover
                        title={series.title}
                        genre={series.genres?.[0]}
                        coverUrl={series.cover_url}
                        compact
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <span className="text-xs font-mono text-[var(--color-text-muted)] uppercase">
                        Capítulo {chapter?.number || 1} • {progress.percentage}%
                      </span>
                      <h4 className="font-display text-sm sm:text-base font-bold truncate group-hover:text-[var(--color-primary)] transition-colors">
                        {series.title}
                      </h4>
                      <div className="w-full bg-[var(--color-border)] h-2 rounded-full overflow-hidden mt-2">
                        <div
                          className="bg-[var(--color-primary)] h-full rounded-full transition-all"
                          style={{ width: `${progress.percentage}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB CONTENT: 2. BADGES */}
      {activeTab === 'BADGES' && (
        <div className="space-y-6">
          <div className="p-5 sm:p-6 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] flex flex-col gap-5 shadow-xs">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <h3 className="font-display text-2xl font-semibold flex items-center gap-2">
                  <Award size={22} className="text-amber-500" />
                  Marcas & Conquistas NANQUIM
                </h3>
                <p className="text-xs sm:text-sm text-[var(--color-text-muted)] max-w-xl">
                  {YOMI_BADGES.length} conquistas desbloqueáveis por tempo de leitura, gêneros explorados e engajamento. Fixe até 3 no topo do perfil!
                </p>
              </div>

              <div className="text-left sm:text-right shrink-0">
                <span className="text-xs sm:text-sm font-semibold tabular-nums">
                  {unlockedCount} de {YOMI_BADGES.length} desbloqueadas
                </span>
                <div className="w-44 bg-[var(--color-border)] h-2 rounded-full overflow-hidden mt-1.5">
                  <div
                    className="bg-gradient-to-r from-[var(--color-manhwa)] to-[var(--color-primary)] h-full rounded-full transition-all duration-500"
                    style={{ width: `${(unlockedCount / YOMI_BADGES.length) * 100}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 border-t border-[var(--color-border)] text-xs text-[var(--color-text-muted)]">
              <span className="tabular-nums">
                Tempo acumulado:{' '}
                <strong className="text-[var(--color-text)]">{formattedReadingTime}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                Gêneros explorados:{' '}
                <strong className="text-[var(--color-text)]">{exploredGenres.length}</strong>
                {exploredGenres.length > 0 ? ` (${exploredGenres.slice(0, 4).join(', ')}${exploredGenres.length > 4 ? '…' : ''})` : ''}
              </span>
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] space-y-3.5 text-xs sm:text-sm shadow-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold mr-1">Categoria:</span>
              {[
                { id: 'ALL', label: 'Todas' },
                { id: 'LEITURA', label: 'Tempo & Leitura' },
                { id: 'GÊNEROS', label: 'Gêneros Explorados' },
                { id: 'ENGAJAMENTO', label: 'Engajamento' },
                { id: 'SOCIAL', label: 'Social' },
                { id: 'FIDELIDADE', label: 'Fidelidade' },
                { id: 'SECRETA', label: 'Secretas' },
              ].map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setBadgeCategoryFilter(cat.id)}
                  className={`px-3 py-1.5 rounded-xl font-medium transition-all cursor-pointer ${
                    badgeCategoryFilter === cat.id
                      ? 'bg-[var(--color-primary)] text-white font-bold shadow-xs'
                      : 'bg-[var(--color-background)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 flex-wrap pt-2.5 border-t border-[var(--color-border)]">
              <span className="font-semibold mr-1">Raridade:</span>
              {[
                { id: 'ALL', label: 'Todas' },
                { id: 'COMUM', label: 'Comum' },
                { id: 'RARO', label: 'Raro' },
                { id: 'ÉPICO', label: 'Épico' },
                { id: 'LENDÁRIO', label: 'Lendário' },
              ].map((r) => (
                <button
                  key={r.id}
                  onClick={() => setBadgeRarityFilter(r.id)}
                  className={`px-3 py-1 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    badgeRarityFilter === r.id
                      ? 'bg-amber-500 text-neutral-950 font-bold shadow-xs'
                      : 'bg-[var(--color-background)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredBadges.map(({ badge, progress }) => (
              <BadgeCard
                key={badge.id}
                badge={badge}
                progress={progress}
                onTogglePin={handleTogglePin}
                canPin={progress.unlocked}
                onClick={() => setSelectedBadgeDetail({ badge, progress })}
              />
            ))}
          </div>
        </div>
      )}

      {/* TAB CONTENT: 3. COLLECTIONS */}
      {activeTab === 'COLLECTIONS' && (
        <div className="space-y-6">
          <div className="p-5 sm:p-6 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] flex items-center justify-between shadow-xs">
            <div>
              <h3 className="font-display text-lg sm:text-xl font-bold">Suas Coleções & Listas</h3>
              <p className="text-xs sm:text-sm text-[var(--color-text-muted)] mt-0.5">
                Organize suas leituras em pastas temáticas personalizadas
              </p>
            </div>
            <button
              onClick={() => setShowCreateCollectionModal(true)}
              className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
            >
              Nova Coleção
            </button>
          </div>

          {collections.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)] text-sm font-sans">
              Você ainda não criou coleções personalizadas.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {collections.map((col) => (
                <div key={col.id} className="p-4 sm:p-5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] space-y-2 shadow-2xs">
                  <h4 className="font-display text-base font-bold">{col.name}</h4>
                  <p className="text-xs sm:text-sm text-[var(--color-text-muted)]">{col.description || 'Sem descrição'}</p>
                  <span className="text-xs font-mono text-[var(--color-text-muted)] block pt-1">
                    {col.items?.length || 0} obras adicionadas
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: 4. STATS */}
      {activeTab === 'STATS' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            <div className="p-5 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs">
              <span className="text-xs sm:text-sm text-[var(--color-text-muted)] font-sans block mb-1">Capítulos Lidos</span>
              <strong className="text-2xl font-mono">{chaptersReadReal}</strong>
            </div>
            <div className="p-5 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs">
              <span className="text-xs sm:text-sm text-[var(--color-text-muted)] font-sans block mb-1">Obras Concluídas</span>
              <strong className="text-2xl font-mono">{completedWorks.length}</strong>
            </div>
            <div className="p-5 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs">
              <span className="text-xs sm:text-sm text-[var(--color-text-muted)] font-sans block mb-1">Tempo de Leitura</span>
              <strong className="text-2xl font-mono text-[var(--color-primary)]">{formattedReadingTime}</strong>
            </div>
            <div className="p-5 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs">
              <span className="text-xs sm:text-sm text-[var(--color-text-muted)] font-sans block mb-1">Marcas Desbloqueadas</span>
              <strong className="text-2xl font-mono text-amber-400">{unlockedCount}</strong>
            </div>
            <div className="p-5 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs">
              <span className="text-xs sm:text-sm text-[var(--color-text-muted)] font-sans block mb-1">Marcadores & Notas</span>
              <strong className="text-2xl font-mono">{bookmarks.length + pageNotes.length}</strong>
            </div>
          </div>

          <ReadingStatsCharts
            userId={effectiveUserId}
            allSeries={allSeries}
            totalMinutes={totalMinutes}
          />
          <ReadingHeatmap />
        </div>
      )}

      {/* TAB CONTENT: 5. BOOKMARKS & PRIVATE NOTES */}
      {activeTab === 'BOOKMARKS' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="font-display text-lg sm:text-xl font-bold flex items-center gap-2">
              <Bookmark size={20} className="text-[var(--color-primary)]" />
              Marcadores & Anotações Privadas
            </h3>

            <div className="flex items-center bg-[var(--color-surface)] p-1 rounded-xl border border-[var(--color-border)] text-xs">
              <button
                onClick={() => setBookmarkSubTab('BOOKMARKS')}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                  bookmarkSubTab === 'BOOKMARKS'
                    ? 'bg-[var(--color-primary)] text-white shadow-2xs'
                    : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                }`}
              >
                <Bookmark size={14} />
                <span>Marcadores ({bookmarks.length})</span>
              </button>
              <button
                onClick={() => setBookmarkSubTab('NOTES')}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                  bookmarkSubTab === 'NOTES'
                    ? 'bg-amber-500 text-neutral-950 shadow-2xs'
                    : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                }`}
              >
                <StickyNote size={14} />
                <span>Anotações Privadas ({pageNotes.length})</span>
              </button>
            </div>
          </div>

          {bookmarkSubTab === 'BOOKMARKS' ? (
            bookmarks.length === 0 ? (
              <div className="p-8 text-center rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)] text-sm font-sans">
                Você ainda não marcou nenhuma página. Enquanto estiver lendo, toque no ícone de marcador para salvar momentos favoritos!
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {bookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    className="p-4 sm:p-5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] space-y-2.5 flex flex-col justify-between shadow-2xs hover:border-[var(--color-primary)]/40 transition-colors"
                  >
                    <div>
                      <span className="text-xs font-mono text-[var(--color-text-muted)]">
                        Capítulo {bm.chapter_number} • Página {bm.page_number}
                      </span>
                      <h4 className="font-display text-base font-bold truncate mt-0.5">
                        {bm.series_title || 'Obra NANQUIM'}
                      </h4>
                      {bm.note && (
                        <p className="text-xs sm:text-sm text-[var(--color-text-muted)] italic mt-1.5 leading-relaxed">
                          "{bm.note}"
                        </p>
                      )}
                    </div>
                    <div className="flex items-center justify-between pt-2.5 border-t border-[var(--color-border)]">
                      <button
                        onClick={() => onOpenReader(bm.series_id, bm.chapter_id, bm.page_number)}
                        className="text-xs sm:text-sm text-[var(--color-primary)] hover:underline font-semibold cursor-pointer"
                      >
                        Ir para Página
                      </button>
                      <button
                        onClick={() => {
                          yomiStorage.removeBookmark(bm.id);
                          loadData();
                        }}
                        className="text-xs sm:text-sm text-[var(--color-text-muted)] hover:text-rose-400 cursor-pointer"
                      >
                        Remover
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : pageNotes.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)] text-sm font-sans space-y-2">
              <StickyNote size={32} className="mx-auto text-amber-500/60" />
              <p className="font-semibold text-[var(--color-text)]">Nenhuma anotação privada registrada ainda.</p>
              <p className="text-xs">
                Durante a leitura, toque no ícone de anotação (ou pressione "N") para salvar seus pensamentos sobre páginas específicas.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {pageNotes.map((pn) => {
                const s = allSeries.find((item) => item.id === pn.series_id);
                return (
                  <div
                    key={pn.id}
                    className="p-4 sm:p-5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] space-y-2.5 flex flex-col justify-between shadow-2xs hover:border-amber-500/40 transition-colors"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs font-mono text-[var(--color-text-muted)]">
                        <span>
                          {pn.chapter_number ? `Capítulo ${pn.chapter_number}` : 'Capítulo'} • Pág. {pn.page_number}
                        </span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-500/15 text-amber-400 font-sans font-semibold">
                          Privada
                        </span>
                      </div>
                      <h4 className="font-display text-base font-bold truncate mt-0.5">{s?.title || 'Obra NANQUIM'}</h4>
                      <p className="text-xs sm:text-sm text-[var(--color-text)] font-sans mt-2 leading-relaxed bg-[var(--color-background)] p-2.5 rounded-lg border border-[var(--color-border)]">
                        {pn.text}
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-2.5 border-t border-[var(--color-border)]">
                      <button
                        onClick={() => onOpenReader(pn.series_id, pn.chapter_id, pn.page_number)}
                        className="text-xs sm:text-sm text-amber-400 hover:underline font-semibold cursor-pointer flex items-center gap-1"
                      >
                        Ir para Página →
                      </button>
                      <button
                        onClick={() => {
                          yomiStorage.deletePageNoteById(pn.id);
                          loadData();
                        }}
                        className="text-xs sm:text-sm text-[var(--color-text-muted)] hover:text-rose-400 cursor-pointer"
                      >
                        Excluir Nota
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODALS */}
      {showEditModal && (
        <EditProfileModal
          isOpen={showEditModal}
          onClose={() => setShowEditModal(false)}
          user={currentUserData}
          onUpdated={() => {
            loadData();
          }}
        />
      )}

      {showCreateCollectionModal && (
        <CreateCollectionModal
          isOpen={showCreateCollectionModal}
          onClose={() => setShowCreateCollectionModal(false)}
          userId={effectiveUserId}
          allSeries={allSeries}
          onCreated={() => loadData()}
        />
      )}

      {showFollowersModal && (
        <FollowersModal
          isOpen={showFollowersModal}
          onClose={() => setShowFollowersModal(false)}
          targetUser={currentUserData}
          currentUserId={effectiveUserId}
          onSelectUser={() => {}}
        />
      )}

      {showOfflineModal && (
        <OfflineManagerModal
          isOpen={showOfflineModal}
          onClose={() => setShowOfflineModal(false)}
          onReadChapter={(sId, cId) => onOpenReader(sId, cId)}
        />
      )}

      {showNotificationModal && (
        <NotificationSettingsModal isOpen={showNotificationModal} onClose={() => setShowNotificationModal(false)} />
      )}

      <BadgeDetailModal
        badge={selectedBadgeDetail?.badge || null}
        progress={selectedBadgeDetail?.progress || null}
        onClose={() => setSelectedBadgeDetail(null)}
      />
    </div>
  );
};
