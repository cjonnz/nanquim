import { auth } from './firebase';
import { yomiFirestore } from './yomiFirestore';
import {
  SHOWCASE_CHAPTERS,
  SHOWCASE_SERIES,
  isShowcaseHidden,
  isShowcaseId,
  setShowcaseHidden as writeShowcaseHidden,
} from '../data/showcaseCatalog';
import {
  Bookmark,
  Chapter,
  ChapterPage,
  Collection,
  NotificationItem,
  NotificationSettings,
  OfflineChapter,
  OfflineStorageStats,
  PageNote,
  ReaderDetailedStats,
  ReadingMode,
  ReadingProgress,
  Series,
  UserProfile,
} from '../types';

const KEYS = {
  SERIES: 'yomi_series_cache',
  CHAPTERS: 'yomi_chapters_cache',
  PROGRESS: 'yomi_reading_progress',
  BOOKMARKS: 'yomi_bookmarks',
  PAGE_NOTES: 'yomi_page_notes',
  COLLECTIONS: 'yomi_collections',
  FAVORITES: 'yomi_favorites',
  LIBRARY_STATUS: 'yomi_library_status',
  NOTIFICATIONS: 'yomi_notifications',
  NOTIFICATION_SETTINGS: 'yomi_notification_settings',
  USER_PROFILE: 'yomi_user_profile_cache',
  READING_MODE: 'yomi_default_reading_mode',
  DAILY_READING: 'yomi_daily_reading_seconds',
} as const;

const IDB_NAME = 'yomi_offline_db';
const IDB_STORE = 'chapters';
const OFFLINE_CACHE_NAME = 'nanquim-offline-pages-v1';

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage quota exceeded or restricted
  }
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível neste navegador.'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'chapter_id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Erro ao abrir banco offline.'));
  });
}

type Listener = () => void;

class YomiStorageService {
  private listeners = new Set<Listener>();
  private offlineCache: OfflineChapter[] = [];

  constructor() {
    void this.refreshOfflineCache();
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach((fn) => {
      try {
        fn();
      } catch {
        // Ignore subscriber error
      }
    });
  }

  async syncCatalogFromFirestore(includeUnpublished = false): Promise<Series[]> {
    try {
      const remoteSeries = await yomiFirestore.listSeries(includeUnpublished);
      safeWriteJson(KEYS.SERIES, remoteSeries);
      this.notify();
      return remoteSeries;
    } catch {
      return this.getSeries();
    }
  }

  isShowcaseVisible(): boolean {
    return !isShowcaseHidden();
  }

  setShowcaseVisible(visible: boolean): void {
    writeShowcaseHidden(!visible);
    this.notify();
  }

  async syncSeriesChapters(seriesId: string, includeDrafts = false): Promise<Chapter[]> {
    if (isShowcaseId(seriesId)) {
      return this.getChaptersBySeries(seriesId);
    }
    try {
      const remote = await yomiFirestore.listChaptersBySeries(seriesId, includeDrafts);
      const existing = safeReadJson<Chapter[]>(KEYS.CHAPTERS, []);
      const filtered = existing.filter((c) => c.series_id !== seriesId);
      const merged = [...filtered, ...remote];
      safeWriteJson(KEYS.CHAPTERS, merged);
      this.notify();
      return remote;
    } catch {
      return this.getChaptersBySeries(seriesId);
    }
  }

  async syncUserCloudData(uid: string): Promise<void> {
    if (!uid || !auth.currentUser?.emailVerified) return;
    try {
      const [progress, bookmarks, notes] = await Promise.all([
        yomiFirestore.listUserProgress(uid).catch(() => null),
        yomiFirestore.listUserBookmarks(uid).catch(() => null),
        yomiFirestore.listUserPageNotes(uid).catch(() => null),
      ]);
      if (progress) safeWriteJson(KEYS.PROGRESS, progress);
      if (bookmarks) safeWriteJson(KEYS.BOOKMARKS, bookmarks);
      if (notes) safeWriteJson(KEYS.PAGE_NOTES, notes);
      this.notify();
    } catch {
      // keep local cache on transient offline errors
    }
  }

  getRemoteSeriesCache(): Series[] {
    return safeReadJson<Series[]>(KEYS.SERIES, []);
  }

  getSeries(): Series[] {
    const remote = this.getRemoteSeriesCache();
    if (isShowcaseHidden()) return remote;
    const existingIds = new Set(remote.map((s) => s.id));
    const extras = SHOWCASE_SERIES.filter((s) => !existingIds.has(s.id));
    return [...remote, ...extras];
  }

  getSeriesById(seriesId: string): Series | undefined {
    const found = this.getRemoteSeriesCache().find((s) => s.id === seriesId);
    if (found) return found;
    return SHOWCASE_SERIES.find((s) => s.id === seriesId);
  }

  upsertSeriesLocal(series: Series): void {
    const all = this.getRemoteSeriesCache();
    const idx = all.findIndex((s) => s.id === series.id);
    if (idx >= 0) all[idx] = series;
    else all.unshift(series);
    safeWriteJson(KEYS.SERIES, all);
    this.notify();
  }

  removeSeriesLocal(seriesId: string): void {
    const all = this.getRemoteSeriesCache().filter((s) => s.id !== seriesId);
    safeWriteJson(KEYS.SERIES, all);
    this.notify();
  }

  getChaptersBySeries(seriesId: string): Chapter[] {
    if (isShowcaseId(seriesId)) {
      return SHOWCASE_CHAPTERS.filter((c) => c.series_id === seriesId).sort(
        (a, b) => a.number - b.number,
      );
    }
    return safeReadJson<Chapter[]>(KEYS.CHAPTERS, [])
      .filter((c) => c.series_id === seriesId)
      .sort((a, b) => a.number - b.number);
  }

  getChapterById(chapterId: string): Chapter | undefined {
    if (isShowcaseId(chapterId)) {
      return SHOWCASE_CHAPTERS.find((c) => c.id === chapterId);
    }
    return safeReadJson<Chapter[]>(KEYS.CHAPTERS, []).find((c) => c.id === chapterId);
  }

  upsertChapterLocal(chapter: Chapter): void {
    const all = safeReadJson<Chapter[]>(KEYS.CHAPTERS, []);
    const idx = all.findIndex((c) => c.id === chapter.id);
    if (idx >= 0) all[idx] = chapter;
    else all.push(chapter);
    safeWriteJson(KEYS.CHAPTERS, all);
    this.notify();
  }

  getCurrentUser(): UserProfile {
    const uid = auth.currentUser?.uid || 'guest';
    return safeReadJson<UserProfile>(KEYS.USER_PROFILE, {
      id: uid,
      name: auth.currentUser?.displayName || 'Leitor NANQUIM',
      username: 'leitor',
      bio: '',
      avatar_url: auth.currentUser?.photoURL || '',
      role: 'READER',
      reading_time_minutes: 0,
      total_reading_seconds: 0,
    });
  }

  updateUserProfile(userId: string, patch: Partial<UserProfile>): UserProfile {
    const current = this.getCurrentUser();
    const next: UserProfile = {
      ...current,
      ...patch,
      id: userId || current.id,
    };
    safeWriteJson(KEYS.USER_PROFILE, next);
    this.notify();
    return next;
  }

  getReadingProgress(seriesId?: string, userId?: string): ReadingProgress[] {
    const uid = userId || auth.currentUser?.uid;
    const all = safeReadJson<ReadingProgress[]>(KEYS.PROGRESS, []);
    return all
      .filter((p) => (!uid || p.user_id === uid) && (!seriesId || p.series_id === seriesId))
      .sort((a, b) => b.last_read_at.localeCompare(a.last_read_at));
  }

  saveReadingProgress(params: {
    series_id: string;
    chapter_id: string;
    page: number;
    totalPages: number;
    scroll_position?: number;
    reading_mode?: ReadingMode;
    immediateFirestore?: boolean;
  }): ReadingProgress {
    const uid = auth.currentUser?.uid || 'guest';
    const total = Math.max(1, params.totalPages || 1);
    const page = Math.max(1, Math.min(total, params.page || 1));
    const percentage = Math.min(100, Math.round((page / total) * 100));
    const completed = percentage >= 95 || page >= total;

    const all = safeReadJson<ReadingProgress[]>(KEYS.PROGRESS, []);
    const id = `${uid}_${params.chapter_id}`;
    const existing = all.find((p) => p.id === id);
    const wasCompleted = !!existing?.completed;

    const record: ReadingProgress = {
      id,
      user_id: uid,
      series_id: params.series_id,
      chapter_id: params.chapter_id,
      page,
      total_pages: total,
      percentage,
      scroll_position: params.scroll_position,
      reading_mode: params.reading_mode,
      completed,
      last_read_at: new Date().toISOString(),
    };

    const next = existing
      ? all.map((p) => (p.id === id ? record : p))
      : [record, ...all];
    safeWriteJson(KEYS.PROGRESS, next);
    this.notify();

    if (auth.currentUser?.emailVerified && params.immediateFirestore) {
      void yomiFirestore.saveReadingProgress(record).catch(() => {});
      if (completed && !wasCompleted) {
        void yomiFirestore.incrementReadingMetrics(0, 1).catch(() => {});
      }
    }
    return record;
  }

  setChapterReadStatus(params: {
    series_id: string;
    chapter_id: string;
    totalPages: number;
    read: boolean;
  }): ReadingProgress {
    const uid = auth.currentUser?.uid || 'guest';
    const total = Math.max(1, params.totalPages || 1);
    const all = safeReadJson<ReadingProgress[]>(KEYS.PROGRESS, []);
    const id = `${uid}_${params.chapter_id}`;
    const existing = all.find((p) => p.id === id);
    const wasCompleted = Boolean(existing?.completed);

    const record: ReadingProgress = {
      id,
      user_id: uid,
      series_id: params.series_id,
      chapter_id: params.chapter_id,
      page: params.read ? total : 1,
      total_pages: total,
      percentage: params.read ? 100 : 0,
      scroll_position: params.read ? 1 : 0,
      reading_mode: existing?.reading_mode,
      completed: params.read,
      last_read_at: new Date().toISOString(),
    };

    const next = existing
      ? all.map((p) => (p.id === id ? record : p))
      : [record, ...all];
    safeWriteJson(KEYS.PROGRESS, next);
    this.notify();

    if (auth.currentUser?.emailVerified) {
      void yomiFirestore.saveReadingProgress(record).catch(() => {});
      if (params.read && !wasCompleted) {
        void yomiFirestore.incrementReadingMetrics(0, 1).catch(() => {});
      }
    }
    return record;
  }

  getSeriesResumeInfo(
    seriesId: string,
    chaptersCount = 0,
    userId?: string,
  ): {
    latestProgress: ReadingProgress | null;
    completedChapterIds: Set<string>;
    completedCount: number;
    overallPercent: number;
    hasAnyProgress: boolean;
  } {
    const list = this.getReadingProgress(seriesId, userId);
    const completedChapterIds = new Set<string>();
    list.forEach((p) => {
      if (p.completed || p.percentage >= 95) {
        completedChapterIds.add(p.chapter_id);
      }
    });
    const active = list.filter((p) => p.completed || p.page > 1 || p.percentage > 0);
    const latestProgress = active[0] || null;
    const completedCount = completedChapterIds.size;
    const overallPercent =
      chaptersCount > 0
        ? Math.min(100, Math.round((completedCount / chaptersCount) * 100))
        : latestProgress
          ? Math.min(100, latestProgress.percentage)
          : 0;
    return {
      latestProgress,
      completedChapterIds,
      completedCount,
      overallPercent,
      hasAnyProgress: Boolean(latestProgress) || completedCount > 0,
    };
  }

  logReadingTime(seconds: number, userId?: string): void {
    if (seconds <= 0) return;
    const current = this.getCurrentUser();
    const targetUid = userId || current.id;
    const totalSeconds = (current.total_reading_seconds || 0) + seconds;
    const totalMinutes = Math.floor(totalSeconds / 60);
    const prevMinutes = current.reading_time_minutes || 0;
    const deltaMinutes = totalMinutes - prevMinutes;

    const todayKey = new Date().toISOString().split('T')[0];
    const dailyMap = safeReadJson<Record<string, Record<string, number>>>(KEYS.DAILY_READING, {});
    const userDays = dailyMap[targetUid] || {};
    userDays[todayKey] = (userDays[todayKey] || 0) + seconds;
    dailyMap[targetUid] = userDays;
    safeWriteJson(KEYS.DAILY_READING, dailyMap);

    this.updateUserProfile(targetUid, {
      total_reading_seconds: totalSeconds,
      reading_time_minutes: totalMinutes,
    });

    if (deltaMinutes > 0 && auth.currentUser?.emailVerified) {
      void yomiFirestore.incrementReadingMetrics(deltaMinutes, 0).catch(() => {});
    }
  }

  getDailyReadingMinutes(userId?: string): Record<string, number> {
    const uid = userId || auth.currentUser?.uid || this.getCurrentUser().id;
    const dailyMap = safeReadJson<Record<string, Record<string, number>>>(KEYS.DAILY_READING, {});
    const userDays = dailyMap[uid] || {};
    const result: Record<string, number> = {};
    Object.entries(userDays).forEach(([dateKey, secs]) => {
      if (secs > 0) {
        result[dateKey] = Math.max(1, Math.round(secs / 60));
      }
    });
    return result;
  }

  getBookmarks(chapterId?: string): Bookmark[] {
    const uid = auth.currentUser?.uid;
    return safeReadJson<Bookmark[]>(KEYS.BOOKMARKS, [])
      .filter((b) => (!uid || b.user_id === uid) && (!chapterId || b.chapter_id === chapterId))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  toggleBookmark(params: {
    seriesId: string;
    seriesTitle?: string;
    chapterId: string;
    chapterNumber: number;
    pageNumber: number;
    note?: string;
  }): boolean {
    const uid = auth.currentUser?.uid;
    if (!uid || !auth.currentUser?.emailVerified) return false;
    const all = safeReadJson<Bookmark[]>(KEYS.BOOKMARKS, []);
    const existing = all.find(
      (b) =>
        b.user_id === uid &&
        b.chapter_id === params.chapterId &&
        b.page_number === params.pageNumber,
    );
    if (existing) {
      safeWriteJson(
        KEYS.BOOKMARKS,
        all.filter((b) => b.id !== existing.id),
      );
      void yomiFirestore.deleteBookmark(existing.id).catch(() => {});
      this.notify();
      return false;
    }

    const bm: Bookmark = {
      id: `bm_${uid}_${params.chapterId}_${params.pageNumber}`,
      user_id: uid,
      series_id: params.seriesId,
      series_title: params.seriesTitle,
      chapter_id: params.chapterId,
      chapter_number: params.chapterNumber,
      page_number: params.pageNumber,
      note: params.note,
      created_at: new Date().toISOString(),
    };
    safeWriteJson(KEYS.BOOKMARKS, [bm, ...all]);
    void yomiFirestore.saveBookmark(bm).catch(() => {});
    this.notify();
    return true;
  }

  removeBookmark(id: string): void {
    const all = safeReadJson<Bookmark[]>(KEYS.BOOKMARKS, []);
    safeWriteJson(
      KEYS.BOOKMARKS,
      all.filter((b) => b.id !== id),
    );
    if (auth.currentUser?.emailVerified) {
      void yomiFirestore.deleteBookmark(id).catch(() => {});
    }
    this.notify();
  }

  getPageNotes(chapterId?: string, userId?: string): PageNote[] {
    const uid = userId || auth.currentUser?.uid;
    return safeReadJson<PageNote[]>(KEYS.PAGE_NOTES, [])
      .filter((n) => (!uid || n.user_id === uid) && (!chapterId || n.chapter_id === chapterId))
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }

  getPageNoteForPage(chapterId: string, pageNumber: number, userId?: string): PageNote | undefined {
    return this.getPageNotes(chapterId, userId).find((n) => n.page_number === pageNumber);
  }

  savePageNote(params: {
    seriesId: string;
    chapterId: string;
    chapterNumber?: number;
    pageNumber: number;
    text: string;
    userId?: string;
  }): PageNote {
    const uid = params.userId || auth.currentUser?.uid || 'guest';
    const all = safeReadJson<PageNote[]>(KEYS.PAGE_NOTES, []);
    const id = `note_${uid}_${params.chapterId}_p${params.pageNumber}`;
    const existing = all.find((n) => n.id === id);
    const ts = new Date().toISOString();
    const note: PageNote = {
      id,
      user_id: uid,
      series_id: params.seriesId,
      chapter_id: params.chapterId,
      chapter_number: params.chapterNumber,
      page_number: params.pageNumber,
      text: params.text.trim(),
      created_at: existing?.created_at || ts,
      updated_at: ts,
    };
    const next = existing ? all.map((n) => (n.id === id ? note : n)) : [note, ...all];
    safeWriteJson(KEYS.PAGE_NOTES, next);
    if (auth.currentUser?.emailVerified) {
      void yomiFirestore.savePageNote(note).catch(() => {});
    }
    this.notify();
    return note;
  }

  deletePageNote(chapterId: string, pageNumber: number, userId?: string): void {
    const uid = userId || auth.currentUser?.uid;
    const all = safeReadJson<PageNote[]>(KEYS.PAGE_NOTES, []);
    const target = all.find(
      (n) => n.chapter_id === chapterId && n.page_number === pageNumber && (!uid || n.user_id === uid),
    );
    if (!target) return;
    this.deletePageNoteById(target.id);
  }

  deletePageNoteById(id: string): void {
    const all = safeReadJson<PageNote[]>(KEYS.PAGE_NOTES, []);
    safeWriteJson(
      KEYS.PAGE_NOTES,
      all.filter((n) => n.id !== id),
    );
    if (auth.currentUser?.emailVerified) {
      void yomiFirestore.deletePageNote(id).catch(() => {});
    }
    this.notify();
  }

  getCollections(userId: string): Collection[] {
    return safeReadJson<Collection[]>(KEYS.COLLECTIONS, []).filter((c) => c.user_id === userId);
  }

  createCollection(
    userId: string,
    input: { name: string; description?: string; items?: string[]; is_public?: boolean },
  ): Collection {
    const all = safeReadJson<Collection[]>(KEYS.COLLECTIONS, []);
    const created: Collection = {
      id: `col_${Date.now()}`,
      user_id: userId,
      name: input.name.trim(),
      description: input.description?.trim() || '',
      items: input.items || [],
      is_public: input.is_public ?? true,
      created_at: new Date().toISOString(),
    };
    safeWriteJson(KEYS.COLLECTIONS, [created, ...all]);
    this.notify();
    return created;
  }

  getFavorites(): string[] {
    return safeReadJson<string[]>(KEYS.FAVORITES, []);
  }

  toggleFavorite(seriesId: string): boolean {
    const favs = this.getFavorites();
    const exists = favs.includes(seriesId);
    const next = exists ? favs.filter((id) => id !== seriesId) : [...favs, seriesId];
    safeWriteJson(KEYS.FAVORITES, next);
    this.notify();
    return !exists;
  }

  getLibraryStatusMap(): Record<string, string> {
    return safeReadJson<Record<string, string>>(KEYS.LIBRARY_STATUS, {});
  }

  setSeriesLibraryStatus(seriesId: string, status: string | null): void {
    const map = this.getLibraryStatusMap();
    if (!status) delete map[seriesId];
    else map[seriesId] = status;
    safeWriteJson(KEYS.LIBRARY_STATUS, map);
    this.notify();
  }

  getDefaultReadingMode(): ReadingMode {
    return safeReadJson<ReadingMode>(KEYS.READING_MODE, 'LTR');
  }

  setDefaultReadingMode(mode: ReadingMode): void {
    safeWriteJson(KEYS.READING_MODE, mode);
  }

  getNotifications(): NotificationItem[] {
    return safeReadJson<NotificationItem[]>(KEYS.NOTIFICATIONS, []);
  }

  markNotificationRead(id: string): void {
    const list = this.getNotifications().map((n) => (n.id === id ? { ...n, read: true } : n));
    safeWriteJson(KEYS.NOTIFICATIONS, list);
    this.notify();
  }

  markAllNotificationsRead(): void {
    const list = this.getNotifications().map((n) => ({ ...n, read: true }));
    safeWriteJson(KEYS.NOTIFICATIONS, list);
    this.notify();
  }

  getNotificationSettings(): NotificationSettings {
    return safeReadJson<NotificationSettings>(KEYS.NOTIFICATION_SETTINGS, {
      new_chapters: true,
      community_replies: true,
      badges_unlocked: true,
      system_announcements: true,
    });
  }

  saveNotificationSettings(settings: NotificationSettings): void {
    safeWriteJson(KEYS.NOTIFICATION_SETTINGS, settings);
    this.notify();
  }

  getReaderDetailedStats(userId: string): ReaderDetailedStats {
    const progresses = this.getReadingProgress(undefined, userId);
    const seriesList = this.getSeries();
    const completed = progresses.filter((p) => p.completed);
    const pagesRead = progresses.reduce((sum, p) => sum + (p.page || 0), 0);
    const genreCounts = new Map<string, number>();

    progresses.forEach((p) => {
      const s = seriesList.find((item) => item.id === p.series_id);
      s?.genres?.forEach((g) => genreCounts.set(g, (genreCounts.get(g) || 0) + 1));
    });

    let favoriteGenre = 'Nenhum';
    let topCount = 0;
    genreCounts.forEach((count, genre) => {
      if (count > topCount) {
        topCount = count;
        favoriteGenre = genre;
      }
    });

    const user = this.getCurrentUser();
    return {
      chapters_read: completed.length,
      pages_read: pagesRead,
      total_minutes: user.reading_time_minutes || 0,
      favorite_genre: favoriteGenre,
      streak_days: progresses.length > 0 ? 1 : 0,
    };
  }

  async refreshOfflineCache(): Promise<OfflineChapter[]> {
    try {
      const db = await openOfflineDb();
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.getAll();
      const items = await new Promise<OfflineChapter[]>((resolve) => {
        req.onsuccess = () => resolve((req.result as OfflineChapter[]) || []);
        req.onerror = () => resolve([]);
      });
      this.offlineCache = items;
      return items;
    } catch {
      return [];
    }
  }

  getOfflineChapters(): OfflineChapter[] {
    return this.offlineCache;
  }

  async getOfflineChapterById(chapterId: string): Promise<OfflineChapter | null> {
    try {
      const db = await openOfflineDb();
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(chapterId);
      return await new Promise((resolve) => {
        req.onsuccess = () => resolve((req.result as OfflineChapter) || null);
        req.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  }

  async downloadChapterOffline(
    series: Series,
    chapter: Chapter,
    pages: ChapterPage[],
    onProgress?: (completed: number, total: number) => void,
  ): Promise<OfflineChapter> {
    if (typeof caches === 'undefined') {
      throw new Error('Armazenamento offline (Cache Storage) indisponível neste navegador.');
    }
    if (pages.length === 0) {
      throw new Error('Este capítulo não possui páginas para salvar offline.');
    }

    const cache = await caches.open(OFFLINE_CACHE_NAME);
    const cachedUrls: string[] = [];
    let totalBytes = 0;

    try {
      for (let i = 0; i < pages.length; i++) {
        const page = pages[i];
        const isDataUrl = page.image_url.startsWith('data:');
        const response = isDataUrl
          ? await fetch(page.image_url)
          : await fetch(page.image_url, { mode: 'cors' });
        if (!response.ok) {
          throw new Error(`Falha ao baixar página ${page.page_number} (${response.status}).`);
        }
        const blob = await response.blob();
        totalBytes += blob.size;
        const cacheKey = isDataUrl
          ? `${window.location.origin}/__nanquim_offline__/${encodeURIComponent(chapter.id)}/p${page.page_number}`
          : page.image_url;
        await cache.put(
          cacheKey,
          new Response(blob, {
            headers: {
              'Content-Type': blob.type || 'image/webp',
            },
          }),
        );
        cachedUrls.push(cacheKey);
        onProgress?.(i + 1, pages.length);
      }
    } catch (error) {
      // Clean up partial downloads so we never report an incomplete chapter as offline
      await Promise.all(cachedUrls.map((url) => cache.delete(url).catch(() => false)));
      throw error;
    }

    const db = await openOfflineDb();
    const record: OfflineChapter = {
      chapter_id: chapter.id,
      series_id: series.id,
      series_title: series.title,
      chapter_number: chapter.number,
      chapter_title: chapter.title,
      pages,
      size_bytes: totalBytes,
      has_cached_blobs: true,
      cached_pages_count: pages.length,
      downloaded_at: new Date().toISOString(),
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    await this.refreshOfflineCache();
    this.notify();
    return record;
  }

  async resolveOfflinePagesWithBlobs(
    chapterId: string,
  ): Promise<{ pages: ChapterPage[]; revoke: () => void } | null> {
    const record = await this.getOfflineChapterById(chapterId);
    if (!record || record.pages.length === 0) return null;

    if (typeof caches === 'undefined') {
      return { pages: record.pages, revoke: () => {} };
    }

    const cache = await caches.open(OFFLINE_CACHE_NAME);
    const createdUrls: string[] = [];
    const resolvedPages: ChapterPage[] = [];

    for (const page of record.pages) {
      const cacheKey = page.image_url.startsWith('data:')
        ? `${window.location.origin}/__nanquim_offline__/${encodeURIComponent(chapterId)}/p${page.page_number}`
        : page.image_url;
      const match = await cache.match(cacheKey);
      if (match) {
        const blob = await match.blob();
        const objectUrl = URL.createObjectURL(blob);
        createdUrls.push(objectUrl);
        resolvedPages.push({ ...page, image_url: objectUrl });
      } else {
        resolvedPages.push(page);
      }
    }

    return {
      pages: resolvedPages,
      revoke: () => {
        createdUrls.forEach((url) => URL.revokeObjectURL(url));
      },
    };
  }

  async removeOfflineChapter(chapterId: string): Promise<void> {
    try {
      const existing = await this.getOfflineChapterById(chapterId);
      if (existing && typeof caches !== 'undefined') {
        const cache = await caches.open(OFFLINE_CACHE_NAME);
        await Promise.all(
          existing.pages.map((p) => {
            const cacheKey = p.image_url.startsWith('data:')
              ? `${window.location.origin}/__nanquim_offline__/${encodeURIComponent(chapterId)}/p${p.page_number}`
              : p.image_url;
            return cache.delete(cacheKey).catch(() => false);
          }),
        );
      }
      const db = await openOfflineDb();
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(chapterId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      await this.refreshOfflineCache();
      this.notify();
    } catch {
      // ignore
    }
  }

  getOfflineStorageStats(): OfflineStorageStats {
    const totalBytes = this.offlineCache.reduce((sum, item) => sum + (item.size_bytes || 0), 0);
    const mb = totalBytes / (1024 * 1024);
    return {
      chapters_count: this.offlineCache.length,
      total_bytes: totalBytes,
      formatted_size: mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(totalBytes / 1024)} KB`,
    };
  }
}

export const yomiStorage = new YomiStorageService();

