import { Badge, YOMI_BADGES, UserBadgeProgress } from '../data/badges';
import { yomiStorage } from './storage';

const PINNED_KEY_PREFIX = 'yomi_pinned_badges_';
const UNLOCKED_KEY_PREFIX = 'yomi_unlocked_badges_';

function readUnlockedMap(userId: string): Record<string, string> {
  try {
    const raw = localStorage.getItem(`${UNLOCKED_KEY_PREFIX}${userId}`);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, string>;
  } catch {
    return {};
  }
}

function writeUnlockedMap(userId: string, map: Record<string, string>): void {
  try {
    localStorage.setItem(`${UNLOCKED_KEY_PREFIX}${userId}`, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export const BadgeEngine = {
  getExploredGenres(userId: string): string[] {
    const progresses = yomiStorage.getReadingProgress(undefined, userId);
    const seriesList = yomiStorage.getSeries();
    const seriesMap = new Map(seriesList.map((s) => [s.id, s]));
    const genres = new Set<string>();

    progresses.forEach((p) => {
      const series = seriesMap.get(p.series_id);
      series?.genres?.forEach((g) => {
        if (g.trim()) genres.add(g.trim());
      });
    });

    return Array.from(genres).sort((a, b) => a.localeCompare(b));
  },

  async getUserBadges(userId: string): Promise<{ badge: Badge; progress: UserBadgeProgress }[]> {
    const progresses = yomiStorage.getReadingProgress(undefined, userId);
    const completedCount = progresses.filter((p) => p.completed).length;
    const notesCount = yomiStorage.getPageNotes(undefined, userId).length;
    const bookmarksCount = yomiStorage.getBookmarks().length;
    const collectionsCount = yomiStorage.getCollections(userId).length;
    const favCount = yomiStorage.getFavorites().length;
    const offlineCount = yomiStorage.getOfflineChapters().length;
    const stats = yomiStorage.getReaderDetailedStats(userId);
    const dailyMinutesMap = yomiStorage.getDailyReadingMinutes(userId);
    const dailySumMinutes = Object.values(dailyMinutesMap).reduce((sum, m) => sum + m, 0);
    const minutes = Math.max(stats.total_minutes, dailySumMinutes);
    const exploredGenresCount = this.getExploredGenres(userId).length;

    let pinned: string[] = [];
    try {
      const raw = localStorage.getItem(`${PINNED_KEY_PREFIX}${userId}`);
      if (raw) pinned = JSON.parse(raw) as string[];
    } catch {
      pinned = [];
    }

    const unlockedMap = readUnlockedMap(userId);
    let dirty = false;

    const hour = new Date().getHours();
    const isNightOwl =
      Boolean(unlockedMap.night_owl) || (progresses.length > 0 && hour >= 0 && hour < 5);

    const metricMap: Record<string, number> = {
      first_page: progresses.length > 0 ? 1 : 0,
      marathon_5: completedCount,
      marathon_25: completedCount,
      marathon_100: completedCount,
      time_15m: minutes,
      time_30m: minutes,
      time_2h: minutes,
      time_5h: minutes,
      time_10h: minutes,
      time_24h: minutes,
      genres_2: exploredGenresCount,
      explorer_genres: exploredGenresCount,
      genres_5: exploredGenresCount,
      genres_8: exploredGenresCount,
      note_taker: notesCount,
      archivist: bookmarksCount,
      curator: collectionsCount,
      critic: 0,
      voice_reader: 0,
      ambassador: 0,
      guild_leader: 0,
      offline_traveler: offlineCount,
      collector_fav: favCount,
      night_owl: isNightOwl ? 1 : 0,
      founder_mark: userId ? 1 : 0,
    };

    const nowIso = new Date().toISOString();

    const results = YOMI_BADGES.map((badge) => {
      const current = metricMap[badge.id] ?? 0;
      const alreadyUnlockedAt = unlockedMap[badge.id];
      const unlocked = Boolean(alreadyUnlockedAt) || current >= badge.target;

      if (unlocked && !alreadyUnlockedAt) {
        unlockedMap[badge.id] = nowIso;
        dirty = true;
      }

      return {
        badge,
        progress: {
          badgeId: badge.id,
          current: Math.min(unlocked ? Math.max(current, badge.target) : current, badge.target),
          unlocked,
          unlockedAt: unlocked ? unlockedMap[badge.id] : undefined,
          isPinned: unlocked && pinned.includes(badge.id),
        },
      };
    });

    if (dirty) {
      writeUnlockedMap(userId, unlockedMap);
    }

    return results;
  },

  async getPinnedBadges(userId: string): Promise<Badge[]> {
    const all = await this.getUserBadges(userId);
    return all.filter((item) => item.progress.isPinned).map((item) => item.badge);
  },

  async setPinnedBadges(userId: string, badgeIds: string[]): Promise<void> {
    try {
      localStorage.setItem(`${PINNED_KEY_PREFIX}${userId}`, JSON.stringify(badgeIds.slice(0, 3)));
    } catch {
      // ignore
    }
  },
};
