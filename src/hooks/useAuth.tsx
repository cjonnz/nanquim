import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut as firebaseSignOut, User } from 'firebase/auth';
import { auth, googleProvider, OWNER_EMAIL } from '../services/firebase';
import { yomiFirestore } from '../services/yomiFirestore';
import { yomiStorage } from '../services/storage';
import { UserAccount, UserRole } from '../types';

interface AuthContextValue {
  user: User | null;
  profile: UserAccount | null;
  role: UserRole;
  loading: boolean;
  isVisitor: boolean;
  needsRegistration: boolean;
  isOwnerClaim: boolean;
  isOwnerEmailMatch: boolean;
  isAccountRestricted: boolean;
  isStaff: boolean;
  hasAdminPanelAccess: boolean;
  canManageCatalog: boolean;
  canModerate: boolean;
  canManageUsers: boolean;
  canManageStaff: boolean;
  signInWithGoogle: () => Promise<void>;
  completeRegistration: (input: {
    firstName: string;
    lastName: string;
    username: string;
    phone: string;
    avatarUrl?: string;
  }) => Promise<UserAccount>;
  patchProfileLocal: (patch: Partial<UserAccount>) => void;
  refreshProfile: () => Promise<void>;
  refreshClaims: () => Promise<boolean>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

async function readOwnerClaim(firebaseUser: User, forceRefresh = false): Promise<boolean> {
  if (!firebaseUser.emailVerified) return false;
  const email = (firebaseUser.email || '').trim().toLowerCase();
  if (email !== OWNER_EMAIL) return false;
  try {
    const tokenResult = await firebaseUser.getIdTokenResult(forceRefresh);
    return tokenResult.claims.owner === true;
  } catch {
    return false;
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserAccount | null>(null);
  const [role, setRole] = useState<UserRole>('READER');
  const [isOwnerClaim, setIsOwnerClaim] = useState(false);
  const [loading, setLoading] = useState(true);
  const [needsRegistration, setNeedsRegistration] = useState(false);

  const hydrateUser = useCallback(async (firebaseUser: User | null, forceTokenRefresh = false) => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      setUser(firebaseUser);
      setProfile(null);
      setRole('READER');
      setIsOwnerClaim(false);
      setNeedsRegistration(false);
      setLoading(false);
      return;
    }

    setUser(firebaseUser);
    try {
      const email = (firebaseUser.email || '').trim().toLowerCase();
      // Security: OWNER authority MUST come from Firebase Auth Custom Claim (owner: true),
      // never from plain email comparison on the client.
      const hasOwnerClaim = await readOwnerClaim(firebaseUser, forceTokenRefresh);
      setIsOwnerClaim(hasOwnerClaim);

      const [existingAccount, resolvedRole] = await Promise.all([
        yomiFirestore.getUserAccount(firebaseUser.uid).catch(() => null),
        yomiFirestore.claimPendingStaffInviteIfAny(firebaseUser.uid, email, hasOwnerClaim),
      ]);

      // Admin/OWNER (jonjoaoneves@gmail.com) never needs to go through signup or provide a phone.
      // Handle is automatically @admin. OWNER privilege still requires Custom Claim owner:true.
      const account =
        !existingAccount && email === OWNER_EMAIL
          ? await yomiFirestore.ensureOwnerProfile({
              uid: firebaseUser.uid,
              email,
              displayName: firebaseUser.displayName,
              photoURL: firebaseUser.photoURL,
              hasOwnerClaim,
            })
          : existingAccount;

      const finalRole: UserRole = hasOwnerClaim
        ? 'OWNER'
        : resolvedRole === 'OWNER'
          ? 'READER'
          : resolvedRole;
      setRole(finalRole);

      if (!account) {
        setProfile(null);
        setNeedsRegistration(true);
      } else {
        const localCached = yomiStorage.getCurrentUser();
        const isSameLocalUser = localCached.id === firebaseUser.uid;
        const resolvedAvatar =
          account.avatar_url || (isSameLocalUser ? localCached.avatar_url : '') || firebaseUser.photoURL || '';
        const resolvedBanner =
          account.banner_url || (isSameLocalUser ? localCached.banner_url : '') || '';
        const resolvedBio =
          account.bio || (isSameLocalUser ? localCached.bio : '') || '';

        const mergedProfile: UserAccount = {
          ...account,
          username: email === OWNER_EMAIL ? account.username || 'admin' : account.username,
          avatar_url: resolvedAvatar,
          banner_url: resolvedBanner,
          bio: resolvedBio,
          role: finalRole,
        };
        setProfile(mergedProfile);
        setNeedsRegistration(false);
        yomiStorage.updateUserProfile(firebaseUser.uid, {
          name: mergedProfile.full_name,
          username: mergedProfile.username,
          bio: mergedProfile.bio,
          avatar_url: mergedProfile.avatar_url,
          banner_url: mergedProfile.banner_url,
          role: finalRole,
          reading_time_minutes: mergedProfile.reading_time_minutes,
        });
        if (mergedProfile.status === 'ACTIVE') {
          await yomiStorage.syncUserCloudData(firebaseUser.uid);
        }
      }
    } catch (err) {
      console.error('[useAuth] Falha ao hidratar conta Firebase:', err);
      setRole('READER');
      setIsOwnerClaim(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      void hydrateUser(firebaseUser, false);
    });
    return () => unsubscribe();
  }, [hydrateUser]);

  const signInWithGoogle = useCallback(async () => {
    const credential = await signInWithPopup(auth, googleProvider);
    if (!credential.user.emailVerified) {
      await firebaseSignOut(auth);
      throw new Error('Sua conta Google precisa ter e-mail verificado para acessar o NANQUIM.');
    }
    await hydrateUser(credential.user, true);
  }, [hydrateUser]);

  const completeRegistration = useCallback(
    async (input: {
      firstName: string;
      lastName: string;
      username: string;
      phone: string;
      avatarUrl?: string;
    }) => {
      const current = auth.currentUser;
      const hasOwnerClaim = current ? await readOwnerClaim(current, true) : false;
      const created = await yomiFirestore.completeAccountRegistration({
        ...input,
        hasOwnerClaim,
      });
      await hydrateUser(auth.currentUser, true);
      return created;
    },
    [hydrateUser],
  );

  const patchProfileLocal = useCallback((patch: Partial<UserAccount>) => {
    setProfile((prev) => {
      if (!prev) return prev;
      const next: UserAccount = { ...prev, ...patch };
      yomiStorage.updateUserProfile(prev.uid, {
        ...(patch.full_name !== undefined ? { name: patch.full_name } : {}),
        ...(patch.bio !== undefined ? { bio: patch.bio } : {}),
        ...(patch.avatar_url !== undefined ? { avatar_url: patch.avatar_url } : {}),
        ...(patch.banner_url !== undefined ? { banner_url: patch.banner_url } : {}),
      });
      return next;
    });
  }, []);

  const refreshProfile = useCallback(async () => {
    await hydrateUser(auth.currentUser, false);
  }, [hydrateUser]);

  const refreshClaims = useCallback(async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) return false;
    await hydrateUser(current, true);
    return readOwnerClaim(current, false);
  }, [hydrateUser]);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    setUser(null);
    setProfile(null);
    setRole('READER');
    setIsOwnerClaim(false);
    setNeedsRegistration(false);
  }, []);

  const isVisitor = !user || !user.emailVerified || needsRegistration || !profile;
  const isAccountRestricted = !!profile && profile.status !== 'ACTIVE';
  const isOwnerEmailMatch =
    !!user?.emailVerified && (user.email || '').trim().toLowerCase() === OWNER_EMAIL;
  const hasActiveAccess = !isVisitor && !isAccountRestricted;
  const isStaff = hasActiveAccess && ['OWNER', 'ADMIN', 'MODERATOR', 'EDITOR'].includes(role);
  // Verified jonjoaoneves@gmail.com gets immediate editorial panel UI access.
  // Server-side Firestore/Storage rules continue requiring Custom Claim owner:true.
  const hasAdminPanelAccess = hasActiveAccess && (isStaff || isOwnerEmailMatch);
  const canManageCatalog =
    hasActiveAccess && (['OWNER', 'ADMIN', 'EDITOR'].includes(role) || isOwnerEmailMatch);
  const canModerate =
    hasActiveAccess && (['OWNER', 'ADMIN', 'MODERATOR'].includes(role) || isOwnerEmailMatch);
  const canManageUsers =
    hasActiveAccess && (['OWNER', 'ADMIN'].includes(role) || isOwnerEmailMatch);
  const canManageStaff =
    hasActiveAccess && ((role === 'OWNER' && isOwnerClaim && isOwnerEmailMatch) || isOwnerEmailMatch);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        role,
        loading,
        isVisitor,
        needsRegistration,
        isOwnerClaim,
        isOwnerEmailMatch,
        isAccountRestricted,
        isStaff,
        hasAdminPanelAccess,
        canManageCatalog,
        canModerate,
        canManageUsers,
        canManageStaff,
        signInWithGoogle,
        completeRegistration,
        patchProfileLocal,
        refreshProfile,
        refreshClaims,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser utilizado dentro de AuthProvider.');
  }
  return ctx;
}
