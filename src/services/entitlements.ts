import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type { Chapter, ChapterAccessTier, SubscriptionPlan, UserEntitlement } from '../types';

export function resolveChapterAccessTier(chapter: Pick<Chapter, 'access_tier'>): ChapterAccessTier {
  return chapter.access_tier === 'SUBSCRIBER' ? 'SUBSCRIBER' : 'FREE';
}

export function isEntitlementActive(entitlement: UserEntitlement | null | undefined): boolean {
  if (!entitlement || !entitlement.has_active_subscription) return false;
  if (entitlement.status !== 'ACTIVE' && entitlement.status !== 'TRIALING') return false;
  return typeof entitlement.valid_until_ms === 'number' && entitlement.valid_until_ms > Date.now();
}

/**
 * UI-level check only. Actual access enforcement MUST come from
 * firestore.rules and storage.rules (and server backend in Phase 3).
 */
export function canReadChapterClient(
  chapter: Pick<Chapter, 'access_tier' | 'published'>,
  entitlement: UserEntitlement | null | undefined,
  canManageCatalog = false,
): boolean {
  if (canManageCatalog) return true;
  if (!chapter.published) return false;
  if (resolveChapterAccessTier(chapter) === 'FREE') return true;
  return isEntitlementActive(entitlement);
}

/**
 * Read-only lookup of the server-managed entitlement document for a UID.
 * Fails closed (returns null) when missing or denied.
 */
export async function getUserEntitlement(uid: string): Promise<UserEntitlement | null> {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, 'userEntitlements', uid));
    return snap.exists() ? (snap.data() as UserEntitlement) : null;
  } catch (error) {
    const message = error instanceof Error ? error.message.toLowerCase() : '';
    if (message.includes('permission') || message.includes('insufficient')) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, `userEntitlements/${uid}`);
  }
}

export async function listActiveSubscriptionPlans(): Promise<SubscriptionPlan[]> {
  try {
    const q = query(collection(db, 'subscriptionPlans'), where('active', '==', true), limit(20));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as SubscriptionPlan)
      .sort((a, b) => a.price_cents - b.price_cents);
  } catch (error) {
    const message = error instanceof Error ? error.message.toLowerCase() : '';
    if (message.includes('permission') || message.includes('insufficient')) {
      return [];
    }
    handleFirestoreError(error, OperationType.LIST, 'subscriptionPlans');
  }
}
