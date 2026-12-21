import { useCallback, useEffect, useRef, useState } from 'react';
import { Badge, UserBadgeProgress } from '../data/badges';
import { BadgeEngine } from '../services/badgeEngine';
import { yomiStorage } from '../services/storage';
import { toast } from '../components/ui/toaster';

export function useBadges(userId?: string) {
  const [badges, setBadges] = useState<{ badge: Badge; progress: UserBadgeProgress }[]>([]);
  const [loading, setLoading] = useState(false);
  const previousUnlockedRef = useRef<Set<string> | null>(null);

  const reload = useCallback(async () => {
    if (!userId) {
      setBadges([]);
      previousUnlockedRef.current = null;
      return;
    }
    setLoading(true);
    try {
      const list = await BadgeEngine.getUserBadges(userId);
      const nextUnlocked = new Set(
        list.filter((item) => item.progress.unlocked).map((item) => item.badge.id),
      );

      if (previousUnlockedRef.current !== null) {
        list.forEach(({ badge, progress }) => {
          if (progress.unlocked && !previousUnlockedRef.current?.has(badge.id)) {
            toast.success(`Conquista desbloqueada: ${badge.title}`);
          }
        });
      }

      previousUnlockedRef.current = nextUnlocked;
      setBadges(list);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void reload();
    const unsub = yomiStorage.subscribe(() => {
      void reload();
    });
    return () => unsub();
  }, [reload]);

  return { badges, loading, reload };
}
