import {
  collection,
  deleteDoc,
  doc,
  DocumentData,
  documentId,
  getCountFromServer,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  QueryConstraint,
  QueryDocumentSnapshot,
  runTransaction,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, listAll, ref, uploadBytes } from 'firebase/storage';
import {
  APP_METADATA,
  auth,
  db,
  handleFirestoreError,
  OperationType,
  storage,
} from './firebase';
import {
  AccountStatus,
  AppSettings,
  AuditLogItem,
  Bookmark,
  Chapter,
  ChapterAccessTier,
  ChapterPage,
  CommentItem,
  PageNote,
  ProcessingUploadJob,
  ReadingProgress,
  ReportItem,
  Series,
  StaffInvite,
  StaffRole,
  StaffRoleRecord,
  SuggestionItem,
  SystemHealthCheck,
  SystemHealthSnapshot,
  UserAccount,
  UserRole,
} from '../types';
import { sanitizeText, validateBrazilianPhone, validateUsername } from '../utils/validation';

const nowIso = () => new Date().toISOString();

export type FirestoreCursor = QueryDocumentSnapshot<DocumentData> | null;

export interface FirestorePage<T> {
  items: T[];
  lastDoc: FirestoreCursor;
  hasMore: boolean;
}

function sliceFirestorePage<T>(
  docs: QueryDocumentSnapshot<DocumentData>[],
  pageSize: number,
): FirestorePage<T> {
  const safeSize = Math.max(1, Math.min(200, pageSize));
  const hasMore = docs.length > safeSize;
  const pageDocs = hasMore ? docs.slice(0, safeSize) : docs;
  return {
    items: pageDocs.map((d) => d.data() as T),
    lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
    hasMore,
  };
}

function requireVerifiedAuth() {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !user.email) {
    throw new Error('Autenticação Google verificada é obrigatória para esta ação.');
  }
  return user;
}

const warnedPublicPaths = new Set<string>();
function isPermissionDenied(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: string }).code;
  const msg = error instanceof Error ? error.message : String(error);
  return code === 'permission-denied' || /missing or insufficient permissions/i.test(msg);
}
function warnPublicReadPending(path: string): void {
  if (warnedPublicPaths.has(path)) return;
  warnedPublicPaths.add(path);
  console.warn(
    `[YOMI] Leitura pública de "${path}" aguardando publicação de firestore.rules no projeto yomi-comics.`,
  );
}

function extractStoragePathFromUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed.startsWith('https://firebasestorage.googleapis.com/')) return null;
  try {
    const parsed = new URL(trimmed);
    const match = parsed.pathname.match(/\/o\/(.+)$/);
    if (!match?.[1]) return null;
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

async function safeDeleteStorageObject(path: string): Promise<void> {
  if (!path) return;
  try {
    await deleteObject(ref(storage, path));
  } catch {
    // Best-effort cleanup (object may already be deleted or user may lack delete role)
  }
}

async function safeDeleteStoragePrefix(prefix: string): Promise<void> {
  if (!prefix) return;
  try {
    const listed = await listAll(ref(storage, prefix));
    await Promise.allSettled(listed.items.map((itemRef) => deleteObject(itemRef)));
  } catch {
    // Best-effort cleanup
  }
}

export const yomiFirestore = {
  async resolveUserRole(uid: string, hasOwnerClaim = false): Promise<UserRole> {
    if (hasOwnerClaim) return 'OWNER';
    try {
      const snap = await getDoc(doc(db, 'staffRoles', uid));
      if (snap.exists()) {
        const data = snap.data() as StaffRoleRecord;
        if (['ADMIN', 'MODERATOR', 'EDITOR'].includes(data.role)) {
          return data.role;
        }
      }
    } catch {
      // Non-staff user or offline fallback
    }
    return 'READER';
  },

  async getUserAccount(uid: string): Promise<UserAccount | null> {
    try {
      const snap = await getDoc(doc(db, 'users', uid));
      if (!snap.exists()) return null;
      return snap.data() as UserAccount;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${uid}`);
    }
  },

  async isUsernameAvailable(rawUsername: string): Promise<boolean> {
    const check = validateUsername(rawUsername);
    if (!check.valid) return false;
    try {
      const snap = await getDoc(doc(db, 'usernames', check.normalized));
      return !snap.exists();
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `usernames/${check.normalized}`);
    }
  },

  async ensureOwnerProfile(input: {
    uid: string;
    email: string;
    displayName?: string | null;
    photoURL?: string | null;
    hasOwnerClaim: boolean;
  }): Promise<UserAccount> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const parts = (input.displayName || 'Admin NANQUIM').trim().split(/\s+/);
    const firstName = sanitizeText(parts[0] || 'Admin', 60);
    const lastName = sanitizeText(parts.slice(1).join(' ') || 'NANQUIM', 60);
    const createdAt = nowIso();

    const fallbackAccount: UserAccount = {
      id: input.uid,
      uid: input.uid,
      username: 'admin',
      first_name: firstName.length >= 2 ? firstName : 'Admin',
      last_name: lastName.length >= 2 ? lastName : 'NANQUIM',
      full_name: `${firstName.length >= 2 ? firstName : 'Admin'} ${lastName.length >= 2 ? lastName : 'NANQUIM'}`,
      email: normalizedEmail,
      phone: '',
      avatar_url: input.photoURL || '',
      banner_url: '',
      bio: 'Administrador principal da plataforma NANQUIM.',
      role: input.hasOwnerClaim ? 'OWNER' : 'READER',
      status: 'ACTIVE',
      reading_time_minutes: 0,
      chapters_read_count: 0,
      created_at: createdAt,
      updated_at: createdAt,
    };

    try {
      const existingSnap = await getDoc(doc(db, 'users', input.uid));
      if (existingSnap.exists()) {
        return existingSnap.data() as UserAccount;
      }
      if (!input.hasOwnerClaim) {
        // Without Custom Claim owner:true, Firestore rules reject role: 'OWNER' creation.
        // Return in-memory @admin session profile so OWNER is never asked to register.
        return fallbackAccount;
      }
      await runTransaction(db, async (tx) => {
        const usernameRef = doc(db, 'usernames', 'admin');
        const userRef = doc(db, 'users', input.uid);
        const [existingUsername, existingUser] = await Promise.all([
          tx.get(usernameRef),
          tx.get(userRef),
        ]);
        if (existingUser.exists()) return;
        if (!existingUsername.exists()) {
          tx.set(usernameRef, {
            uid: input.uid,
            username: 'admin',
            created_at: createdAt,
          });
        }
        tx.set(userRef, fallbackAccount);
        tx.set(doc(db, 'staffRoles', input.uid), {
          uid: input.uid,
          email: normalizedEmail,
          role: 'OWNER',
          assigned_by: input.uid,
          updated_at: createdAt,
        });
      });
      return fallbackAccount;
    } catch {
      return fallbackAccount;
    }
  },

  async completeAccountRegistration(input: {
    firstName: string;
    lastName: string;
    username: string;
    phone: string;
    avatarUrl?: string;
    hasOwnerClaim?: boolean;
  }): Promise<UserAccount> {
    const user = requireVerifiedAuth();
    const firstName = sanitizeText(input.firstName, 60);
    const lastName = sanitizeText(input.lastName, 60);
    if (firstName.length < 1) {
      throw new Error('Informe ao menos um nome.');
    }

    const normalizedEmail = (user.email || '').trim().toLowerCase();
    const isOwner = Boolean(input.hasOwnerClaim);

    const usernameCheck = validateUsername(isOwner ? 'admin' : input.username);
    if (!usernameCheck.valid) {
      throw new Error(usernameCheck.error || 'Apelido inválido.');
    }

    let formattedPhone = '';
    if (input.phone.trim()) {
      const phoneCheck = validateBrazilianPhone(input.phone);
      if (!phoneCheck.valid) {
        throw new Error(phoneCheck.error || 'Telefone inválido.');
      }
      formattedPhone = phoneCheck.formatted;
    }

    let assignedRole: UserRole = isOwner ? 'OWNER' : 'READER';

    // Check pending non-expired, non-revoked staff invite if not owner
    let inviteRole: Exclude<StaffRole, 'OWNER'> | null = null;
    if (!isOwner && normalizedEmail) {
      try {
        const inviteSnap = await getDoc(doc(db, 'staffInvites', normalizedEmail));
        if (inviteSnap.exists()) {
          const inviteData = inviteSnap.data() as StaffInvite;
          const notRevoked = !inviteData.revoked;
          const notExpired = !inviteData.expires_at_ms || inviteData.expires_at_ms > Date.now();
          if (notRevoked && notExpired) {
            inviteRole = inviteData.role;
            assignedRole = inviteRole;
          }
        }
      } catch {
        // Ignore if no invite exists
      }
    }

    if (!isOwner && !inviteRole) {
      const settings = await this.getAppSettings();
      if (settings.allow_new_registrations === false) {
        throw new Error('Novos cadastros de leitores estão temporariamente pausados pela administração.');
      }
    }

    const createdAt = nowIso();
    const account: UserAccount = {
      id: user.uid,
      uid: user.uid,
      username: usernameCheck.normalized,
      first_name: firstName,
      last_name: lastName,
      full_name: [firstName, lastName].filter(Boolean).join(' '),
      email: normalizedEmail,
      phone: formattedPhone,
      avatar_url: sanitizeText(input.avatarUrl ?? user.photoURL ?? '', 800),
      banner_url: '',
      bio: '',
      role: assignedRole,
      status: 'ACTIVE',
      reading_time_minutes: 0,
      chapters_read_count: 0,
      created_at: createdAt,
      updated_at: createdAt,
    };

    try {
      await runTransaction(db, async (tx) => {
        const usernameRef = doc(db, 'usernames', usernameCheck.normalized);
        const userRef = doc(db, 'users', user.uid);
        const existingUsername = await tx.get(usernameRef);
        if (existingUsername.exists()) {
          throw new Error('Este apelido público (@username) já está em uso.');
        }
        const existingUser = await tx.get(userRef);
        if (existingUser.exists()) {
          throw new Error('Sua conta já possui um cadastro concluído.');
        }

        tx.set(usernameRef, {
          uid: user.uid,
          username: usernameCheck.normalized,
          created_at: createdAt,
        });

        tx.set(userRef, account);

        if (isOwner) {
          tx.set(doc(db, 'staffRoles', user.uid), {
            uid: user.uid,
            email: normalizedEmail,
            role: 'OWNER',
            assigned_by: user.uid,
            updated_at: createdAt,
          });
        } else if (inviteRole) {
          tx.set(doc(db, 'staffRoles', user.uid), {
            uid: user.uid,
            email: normalizedEmail,
            role: inviteRole,
            assigned_by: 'INVITE',
            updated_at: createdAt,
          });
          tx.delete(doc(db, 'staffInvites', normalizedEmail));
        }
      });
      return account;
    } catch (error) {
      if (error instanceof Error && error.message.includes('apelido')) throw error;
      if (error instanceof Error && error.message.includes('cadastro')) throw error;
      handleFirestoreError(error, OperationType.CREATE, `users/${user.uid}`);
    }
  },

  async claimPendingStaffInviteIfAny(
    uid: string,
    email: string,
    hasOwnerClaim = false,
  ): Promise<UserRole> {
    const normalizedEmail = email.trim().toLowerCase();
    if (hasOwnerClaim) {
      try {
        const existingRoleSnap = await getDoc(doc(db, 'staffRoles', uid));
        if (!existingRoleSnap.exists()) {
          await setDoc(doc(db, 'staffRoles', uid), {
            uid,
            email: normalizedEmail,
            role: 'OWNER',
            assigned_by: uid,
            updated_at: nowIso(),
          });
        }
      } catch {
        // Ignore if staffRoles write is already present or pending rules deploy
      }
      return 'OWNER';
    }

    try {
      const inviteRef = doc(db, 'staffInvites', normalizedEmail);
      const inviteSnap = await getDoc(inviteRef);
      if (inviteSnap.exists()) {
        const invite = inviteSnap.data() as StaffInvite;
        const notRevoked = !invite.revoked;
        const notExpired = !invite.expires_at_ms || invite.expires_at_ms > Date.now();
        if (notRevoked && notExpired) {
          const ts = nowIso();
          await setDoc(doc(db, 'staffRoles', uid), {
            uid,
            email: normalizedEmail,
            role: invite.role,
            assigned_by: invite.invited_by,
            updated_at: ts,
          });
          await deleteDoc(inviteRef);
          return invite.role;
        }
      }
    } catch {
      // No pending valid invite
    }

    return this.resolveUserRole(uid, false);
  },

  async updateOwnProfile(input: {
    firstName: string;
    lastName: string;
    phone: string;
    bio: string;
    avatarUrl: string;
    bannerUrl?: string;
    isOwner?: boolean;
  }): Promise<void> {
    const user = requireVerifiedAuth();
    const firstName = sanitizeText(input.firstName, 60);
    const lastName = sanitizeText(input.lastName, 60);
    const fullName = [firstName, lastName].filter(Boolean).join(' ') || 'Leitor NANQUIM';
    let formattedPhone = '';
    if (input.phone.trim()) {
      const phoneCheck = validateBrazilianPhone(input.phone);
      if (!phoneCheck.valid) {
        throw new Error(phoneCheck.error || 'Telefone inválido.');
      }
      formattedPhone = phoneCheck.formatted;
    }

    try {
      const payload: Record<string, unknown> = {
        first_name: firstName || 'Leitor',
        last_name: lastName,
        full_name: fullName,
        phone: formattedPhone,
        bio: sanitizeText(input.bio, 240),
        avatar_url: sanitizeText(input.avatarUrl, 800),
        updated_at: nowIso(),
      };
      if (input.bannerUrl !== undefined) {
        payload.banner_url = sanitizeText(input.bannerUrl, 800);
      }
      await updateDoc(doc(db, 'users', user.uid), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
    }
  },

  async updateOwnAvatar(avatarUrl: string): Promise<void> {
    const user = requireVerifiedAuth();
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        avatar_url: sanitizeText(avatarUrl, 800),
        updated_at: nowIso(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
    }
  },

  async updateOwnBanner(bannerUrl: string): Promise<void> {
    const user = requireVerifiedAuth();
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        banner_url: sanitizeText(bannerUrl, 800),
        updated_at: nowIso(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
    }
  },

  async uploadUserAvatar(file: File): Promise<string> {
    const user = requireVerifiedAuth();
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      throw new Error('Formato não suportado. Use PNG, JPEG ou WebP.');
    }
    if (file.size > 5 * 1024 * 1024) {
      throw new Error('A imagem deve ter no máximo 5 MB.');
    }
    const ext = file.name.split('.').pop() || 'webp';
    const fileRef = ref(storage, `users/${user.uid}/avatar/avatar_${Date.now()}.${ext}`);
    await uploadBytes(fileRef, file, { contentType: file.type });
    return getDownloadURL(fileRef);
  },

  async uploadUserBanner(file: File): Promise<string> {
    const user = requireVerifiedAuth();
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      throw new Error('Formato não suportado. Use PNG, JPEG ou WebP.');
    }
    if (file.size > 8 * 1024 * 1024) {
      throw new Error('A foto de capa deve ter no máximo 8 MB.');
    }
    const ext = file.name.split('.').pop() || 'webp';
    const fileRef = ref(storage, `users/${user.uid}/banner/banner_${Date.now()}.${ext}`);
    await uploadBytes(fileRef, file, { contentType: file.type });
    return getDownloadURL(fileRef);
  },

  async incrementReadingMetrics(minutesDelta: number, chaptersDelta: number): Promise<void> {
    const user = auth.currentUser;
    if (!user || !user.emailVerified) return;
    if (minutesDelta <= 0 && chaptersDelta <= 0) return;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        reading_time_minutes: increment(Math.max(0, Math.round(minutesDelta))),
        chapters_read_count: increment(Math.max(0, Math.round(chaptersDelta))),
        updated_at: nowIso(),
      });
    } catch {
      // Best effort metrics sync
    }
  },

  async listAllAccountsForAdmin(): Promise<UserAccount[]> {
    try {
      const q = query(collection(db, 'users'), orderBy('created_at', 'desc'), limit(200));
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as UserAccount);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'users');
    }
  },

  async listAccountsPage(pageSize = 50, cursor: FirestoreCursor = null): Promise<FirestorePage<UserAccount>> {
    const safeSize = Math.max(1, Math.min(200, pageSize));
    const constraints: QueryConstraint[] = [
      orderBy('created_at', 'desc'),
      orderBy(documentId(), 'desc'),
      ...(cursor ? [startAfter(cursor)] : []),
      limit(safeSize + 1),
    ];
    try {
      const snap = await getDocs(query(collection(db, 'users'), ...constraints));
      return sliceFirestorePage<UserAccount>(snap.docs, safeSize);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'users');
    }
  },

  async setUserAccountStatus(
    targetUid: string,
    status: AccountStatus,
    reason?: string,
  ): Promise<void> {
    const actor = requireVerifiedAuth();
    const cleanedReason = sanitizeText(reason || '', 300);
    try {
      const payload: Record<string, unknown> = {
        status,
        updated_at: nowIso(),
      };
      if (cleanedReason) payload.status_reason = cleanedReason;
      await updateDoc(doc(db, 'users', targetUid), payload);
      await this.appendAuditLog({
        action: 'USER_STATUS_CHANGE',
        targetType: 'USER',
        targetId: targetUid,
        result: 'SUCCESS',
        details: `Status alterado para ${status} por ${actor.email}${cleanedReason ? ` — Motivo: ${cleanedReason}` : ''}`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
    }
  },

  async clearUserProfileAbuse(
    targetUid: string,
    fields: { avatar?: boolean; banner?: boolean; bio?: boolean },
    reason?: string,
  ): Promise<void> {
    const actor = requireVerifiedAuth();
    const cleanedReason = sanitizeText(reason || '', 260);
    const payload: Record<string, unknown> = { updated_at: nowIso() };
    const cleared: string[] = [];
    if (fields.avatar) {
      payload.avatar_url = '';
      cleared.push('avatar');
    }
    if (fields.banner) {
      payload.banner_url = '';
      cleared.push('banner');
    }
    if (fields.bio) {
      payload.bio = '';
      cleared.push('bio');
    }
    if (cleared.length === 0) return;
    try {
      await updateDoc(doc(db, 'users', targetUid), payload);
      await this.appendAuditLog({
        action: 'USER_PROFILE_CLEANUP',
        targetType: 'USER',
        targetId: targetUid,
        result: 'SUCCESS',
        details: `Campos removidos por moderação (${cleared.join(', ')}) por ${actor.email}${cleanedReason ? ` — ${cleanedReason}` : ''}`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
    }
  },

  // =========================================================================
  // Staff & RBAC (OWNER ONLY)
  // =========================================================================
  async listStaffRoles(): Promise<StaffRoleRecord[]> {
    try {
      const snap = await getDocs(query(collection(db, 'staffRoles'), limit(100)));
      return snap.docs.map((d) => d.data() as StaffRoleRecord);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'staffRoles');
    }
  },

  async listStaffInvites(): Promise<StaffInvite[]> {
    try {
      const snap = await getDocs(query(collection(db, 'staffInvites'), limit(100)));
      return snap.docs
        .map((d) => d.data() as StaffInvite)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'staffInvites');
    }
  },

  async inviteStaff(
    email: string,
    role: Exclude<StaffRole, 'OWNER'>,
    expiresInDays = 7,
  ): Promise<void> {
    const actor = requireVerifiedAuth();
    const normalized = email.trim().toLowerCase();
    if (!normalized) {
      throw new Error('E-mail inválido.');
    }
    const clampedDays = Math.max(1, Math.min(30, Math.round(expiresInDays)));
    const expiresMs = Date.now() + clampedDays * 24 * 60 * 60 * 1000;
    try {
      await setDoc(doc(db, 'staffInvites', normalized), {
        email: normalized,
        role,
        invited_by: actor.uid,
        created_at: nowIso(),
        expires_at: new Date(expiresMs).toISOString(),
        expires_at_ms: expiresMs,
        revoked: false,
      });
      await this.appendAuditLog({
        action: 'STAFF_INVITE',
        targetType: 'STAFF_INVITE',
        targetId: normalized,
        result: 'SUCCESS',
        details: `Convite criado para ${normalized} com papel ${role} (expira em ${clampedDays}d)`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `staffInvites/${normalized}`);
    }
  },

  async revokeStaffInvite(email: string): Promise<void> {
    const normalized = email.trim().toLowerCase();
    try {
      await deleteDoc(doc(db, 'staffInvites', normalized));
      await this.appendAuditLog({
        action: 'STAFF_INVITE_REVOKE',
        targetType: 'STAFF_INVITE',
        targetId: normalized,
        result: 'SUCCESS',
        details: `Convite revogado para ${normalized}`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `staffInvites/${normalized}`);
    }
  },

  async updateStaffRole(
    targetUid: string,
    targetEmail: string,
    nextRole: StaffRole | 'READER',
  ): Promise<void> {
    const actor = requireVerifiedAuth();
    try {
      const existingRoleSnap = await getDoc(doc(db, 'staffRoles', targetUid));
      if (existingRoleSnap.exists() && existingRoleSnap.data()?.role === 'OWNER') {
        throw new Error('O proprietário principal não pode ser rebaixado ou removido.');
      }
      const ts = nowIso();
      const batch = writeBatch(db);
      if (nextRole === 'READER') {
        batch.delete(doc(db, 'staffRoles', targetUid));
      } else {
        batch.set(doc(db, 'staffRoles', targetUid), {
          uid: targetUid,
          email: targetEmail.trim().toLowerCase(),
          role: nextRole,
          assigned_by: actor.uid,
          updated_at: ts,
        });
      }
      batch.update(doc(db, 'users', targetUid), {
        role: nextRole,
        updated_at: ts,
      });
      await batch.commit();
      await this.appendAuditLog({
        action: 'STAFF_ROLE_UPDATE',
        targetType: 'STAFF_ROLE',
        targetId: targetUid,
        result: 'SUCCESS',
        details: `Papel de ${targetEmail} alterado para ${nextRole}`,
      });
    } catch (error) {
      if (error instanceof Error && error.message.includes('proprietário')) throw error;
      handleFirestoreError(error, OperationType.UPDATE, `staffRoles/${targetUid}`);
    }
  },

  // =========================================================================
  // Catalog: Series, Chapters & Pages
  // =========================================================================
  async listSeries(includeUnpublished = false): Promise<Series[]> {
    try {
      const q = includeUnpublished
        ? query(collection(db, 'series'), limit(120))
        : query(collection(db, 'series'), where('published', '==', true), limit(120));
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => d.data() as Series)
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    } catch (error) {
      if (!includeUnpublished && isPermissionDenied(error)) {
        warnPublicReadPending('series');
        return [];
      }
      handleFirestoreError(error, OperationType.LIST, 'series');
    }
  },

  async listSeriesPage(
    pageSize = 40,
    cursor: FirestoreCursor = null,
    includeUnpublished = false,
  ): Promise<FirestorePage<Series>> {
    const safeSize = Math.max(1, Math.min(200, pageSize));
    const constraints: QueryConstraint[] = [
      ...(includeUnpublished ? [] : [where('published', '==', true)]),
      orderBy('updated_at', 'desc'),
      orderBy(documentId(), 'desc'),
      ...(cursor ? [startAfter(cursor)] : []),
      limit(safeSize + 1),
    ];
    try {
      const snap = await getDocs(query(collection(db, 'series'), ...constraints));
      return sliceFirestorePage<Series>(snap.docs, safeSize);
    } catch (error) {
      if (!includeUnpublished && isPermissionDenied(error)) {
        warnPublicReadPending('series');
        return { items: [], lastDoc: null, hasMore: false };
      }
      handleFirestoreError(error, OperationType.LIST, 'series');
    }
  },

  async upsertSeries(series: Series): Promise<Series> {
    requireVerifiedAuth();
    const ts = nowIso();
    const payload: Series = {
      ...series,
      format:
        series.format === 'MANGA' || series.format === 'HQ' || series.format === 'MANHWA'
          ? series.format
          : 'MANGA',
      title: sanitizeText(series.title, 120),
      synopsis: sanitizeText(series.synopsis, 2000),
      author: sanitizeText(series.author, 100),
      genres: (series.genres || []).slice(0, 10),
      ...(series.slug !== undefined ? { slug: sanitizeText(series.slug, 140) } : {}),
      ...(series.artist !== undefined ? { artist: sanitizeText(series.artist, 100) } : {}),
      ...(series.banner_url !== undefined ? { banner_url: sanitizeText(series.banner_url, 800) } : {}),
      created_at: series.created_at || ts,
      updated_at: ts,
    };
    try {
      await setDoc(doc(db, 'series', payload.id), payload);
      return payload;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `series/${payload.id}`);
    }
  },

  async uploadSeriesCover(
    seriesId: string,
    file: File,
    previousUrl?: string,
    kind: 'cover' | 'banner' = 'cover',
  ): Promise<string> {
    requireVerifiedAuth();
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      throw new Error('Imagem deve estar em PNG, JPEG ou WebP.');
    }
    if (file.size > 8 * 1024 * 1024) {
      throw new Error('A imagem deve ter no máximo 8 MB.');
    }
    const ext = file.name.split('.').pop() || 'webp';
    const prefix = kind === 'banner' ? 'banner' : 'cover';
    const storagePath = `series/${seriesId}/covers/${prefix}_${Date.now()}.${ext}`;
    const storageRef = ref(storage, storagePath);
    await uploadBytes(storageRef, file, { contentType: file.type });
    const nextUrl = await getDownloadURL(storageRef);

    const oldPath = extractStoragePathFromUrl(previousUrl);
    if (oldPath && oldPath !== storagePath && oldPath.startsWith(`series/${seriesId}/covers/`)) {
      void safeDeleteStorageObject(oldPath);
    }
    return nextUrl;
  },

  async deleteStoragePath(storagePath: string): Promise<void> {
    await safeDeleteStorageObject(storagePath);
  },

  async deleteStorageByUrl(url?: string | null): Promise<void> {
    const path = extractStoragePathFromUrl(url);
    if (path) {
      await safeDeleteStorageObject(path);
    }
  },

  async deleteSeries(seriesId: string): Promise<void> {
    requireVerifiedAuth();
    try {
      const chapters = await this.listChaptersBySeries(seriesId, true);
      if (chapters.length > 0) {
        throw new Error(
          `Esta obra possui ${chapters.length} capítulo(s) vinculado(s). Remova ou arquive os capítulos antes de excluir a obra.`,
        );
      }
      await deleteDoc(doc(db, 'series', seriesId));
      await safeDeleteStoragePrefix(`series/${seriesId}/covers`);
      await this.appendAuditLog({
        action: 'SERIES_DELETE',
        targetType: 'SERIES',
        targetId: seriesId,
        result: 'SUCCESS',
        details: `Obra ${seriesId} removida do catálogo`,
      });
    } catch (error) {
      if (error instanceof Error && error.message.includes('capítulo(s) vinculado')) throw error;
      handleFirestoreError(error, OperationType.DELETE, `series/${seriesId}`);
    }
  },

  async listChaptersBySeries(seriesId: string, includeDrafts = false): Promise<Chapter[]> {
    try {
      const q = includeDrafts
        ? query(collection(db, 'chapters'), where('series_id', '==', seriesId), limit(200))
        : query(
            collection(db, 'chapters'),
            where('series_id', '==', seriesId),
            where('published', '==', true),
            limit(200),
          );
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => d.data() as Chapter)
        .sort((a, b) => a.number - b.number);
    } catch (error) {
      if (!includeDrafts && isPermissionDenied(error)) {
        warnPublicReadPending(`chapters?series_id=${seriesId}`);
        return [];
      }
      handleFirestoreError(error, OperationType.LIST, `chapters?series_id=${seriesId}`);
    }
  },

  async listChaptersBySeriesPage(
    seriesId: string,
    pageSize = 40,
    cursor: FirestoreCursor = null,
    includeDrafts = false,
    direction: 'ASC' | 'DESC' = 'ASC',
  ): Promise<FirestorePage<Chapter>> {
    const safeSize = Math.max(1, Math.min(200, pageSize));
    const dir = direction === 'DESC' ? 'desc' : 'asc';
    const constraints: QueryConstraint[] = [
      where('series_id', '==', seriesId),
      ...(includeDrafts ? [] : [where('published', '==', true)]),
      orderBy('number', dir),
      orderBy(documentId(), dir),
      ...(cursor ? [startAfter(cursor)] : []),
      limit(safeSize + 1),
    ];
    try {
      const snap = await getDocs(query(collection(db, 'chapters'), ...constraints));
      return sliceFirestorePage<Chapter>(snap.docs, safeSize);
    } catch (error) {
      if (!includeDrafts && isPermissionDenied(error)) {
        warnPublicReadPending(`chapters?series_id=${seriesId}`);
        return { items: [], lastDoc: null, hasMore: false };
      }
      handleFirestoreError(error, OperationType.LIST, `chapters?series_id=${seriesId}`);
    }
  },

  async upsertChapter(chapter: Chapter): Promise<Chapter> {
    requireVerifiedAuth();
    const payload: Chapter = {
      ...chapter,
      title: sanitizeText(chapter.title, 160),
      ...(chapter.volume !== undefined && Number.isFinite(chapter.volume)
        ? { volume: Math.max(0, Math.min(1000, chapter.volume)) }
        : {}),
      created_at: chapter.created_at || nowIso(),
      updated_at: nowIso(),
    };
    try {
      await setDoc(doc(db, 'chapters', payload.id), payload);
      return payload;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `chapters/${payload.id}`);
    }
  },

  async deleteChapter(chapterId: string, seriesId?: string): Promise<void> {
    requireVerifiedAuth();
    try {
      let resolvedSeriesId = seriesId;
      let pagePaths: string[] = [];
      try {
        const pagesSnap = await getDoc(doc(db, 'chapterPages', chapterId));
        if (pagesSnap.exists()) {
          const data = pagesSnap.data() as { series_id?: string; pages?: ChapterPage[] };
          if (!resolvedSeriesId && data.series_id) resolvedSeriesId = data.series_id;
          pagePaths = (data.pages || [])
            .map((p) => p.storage_path)
            .filter((p): p is string => Boolean(p));
        }
      } catch {
        // Ignore if pages doc does not exist
      }

      if (pagePaths.length > 0) {
        await Promise.allSettled(pagePaths.map((path) => safeDeleteStorageObject(path)));
      }
      if (resolvedSeriesId) {
        await safeDeleteStoragePrefix(`series/${resolvedSeriesId}/chapters/${chapterId}/pages`);
      }

      await deleteDoc(doc(db, 'chapters', chapterId));
      await deleteDoc(doc(db, 'chapterPages', chapterId)).catch(() => {});
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `chapters/${chapterId}`);
    }
  },

  async getChapterPages(chapterId: string): Promise<ChapterPage[]> {
    requireVerifiedAuth();
    try {
      const snap = await getDoc(doc(db, 'chapterPages', chapterId));
      if (!snap.exists()) return [];
      const data = snap.data() as { pages?: ChapterPage[] };
      return (data.pages || []).slice().sort((a, b) => a.page_number - b.page_number);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `chapterPages/${chapterId}`);
    }
  },

  async saveChapterPages(
    chapterId: string,
    seriesId: string,
    published: boolean,
    pages: ChapterPage[],
    accessTier: ChapterAccessTier = 'FREE',
  ): Promise<void> {
    requireVerifiedAuth();
    try {
      await setDoc(doc(db, 'chapterPages', chapterId), {
        chapter_id: chapterId,
        series_id: seriesId,
        published,
        access_tier: accessTier,
        pages,
        updated_at: nowIso(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `chapterPages/${chapterId}`);
    }
  },

  async uploadChapterPageBlob(
    seriesId: string,
    chapterId: string,
    pageNumber: number,
    blob: Blob,
  ): Promise<{ imageUrl: string; storagePath: string }> {
    requireVerifiedAuth();
    const padded = String(pageNumber).padStart(4, '0');
    const ext = blob.type === 'image/jpeg' ? 'jpg' : 'webp';
    const storagePath = `series/${seriesId}/chapters/${chapterId}/pages/page_${padded}.${ext}`;
    const storageRef = ref(storage, storagePath);
    await uploadBytes(storageRef, blob, { contentType: blob.type || 'image/webp' });
    const imageUrl = await getDownloadURL(storageRef);
    return { imageUrl, storagePath };
  },

  // =========================================================================
  // Reader Progress, Bookmarks, Page Notes & Ratings
  // =========================================================================
  async listUserProgress(uid: string): Promise<ReadingProgress[]> {
    try {
      const q = query(collection(db, 'readingProgress'), where('user_id', '==', uid), limit(200));
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as ReadingProgress);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'readingProgress');
    }
  },

  async saveReadingProgress(progress: ReadingProgress): Promise<void> {
    const user = requireVerifiedAuth();
    const id = `${user.uid}_${progress.chapter_id}`;
    try {
      await setDoc(doc(db, 'readingProgress', id), {
        ...progress,
        id,
        user_id: user.uid,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `readingProgress/${id}`);
    }
  },

  async listUserBookmarks(uid: string): Promise<Bookmark[]> {
    try {
      const q = query(collection(db, 'bookmarks'), where('user_id', '==', uid), limit(200));
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as Bookmark);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'bookmarks');
    }
  },

  async saveBookmark(bm: Bookmark): Promise<void> {
    const user = requireVerifiedAuth();
    try {
      await setDoc(doc(db, 'bookmarks', bm.id), { ...bm, user_id: user.uid });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `bookmarks/${bm.id}`);
    }
  },

  async deleteBookmark(id: string): Promise<void> {
    requireVerifiedAuth();
    try {
      await deleteDoc(doc(db, 'bookmarks', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `bookmarks/${id}`);
    }
  },

  async listUserPageNotes(uid: string): Promise<PageNote[]> {
    try {
      const q = query(collection(db, 'pageNotes'), where('user_id', '==', uid), limit(200));
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as PageNote);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'pageNotes');
    }
  },

  async savePageNote(note: PageNote): Promise<void> {
    const user = requireVerifiedAuth();
    try {
      await setDoc(doc(db, 'pageNotes', note.id), {
        ...note,
        user_id: user.uid,
        text: sanitizeText(note.text, 1200),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `pageNotes/${note.id}`);
    }
  },

  async deletePageNote(id: string): Promise<void> {
    requireVerifiedAuth();
    try {
      await deleteDoc(doc(db, 'pageNotes', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `pageNotes/${id}`);
    }
  },

  async rateSeries(seriesId: string, score: number): Promise<void> {
    const user = requireVerifiedAuth();
    const clamped = Math.max(1, Math.min(5, Math.round(score)));
    const ratingId = `${seriesId}_${user.uid}`;
    try {
      await setDoc(doc(db, 'ratings', ratingId), {
        series_id: seriesId,
        user_id: user.uid,
        score: clamped,
        updated_at: nowIso(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `ratings/${ratingId}`);
    }
  },

  // =========================================================================
  // Comments, Reports & Community Suggestions
  // =========================================================================
  async listComments(
    seriesId: string,
    chapterId?: string | null,
    includeModerated = false,
  ): Promise<CommentItem[]> {
    const page = await this.listCommentsPage({
      seriesId,
      chapterId: chapterId ?? null,
      parentCommentId: null,
      includeModerated,
      sortBy: 'RECENT',
      pageSize: 50,
      cursor: null,
    });
    return page.items;
  },

  async createComment(input: {
    seriesId: string;
    chapterId?: string | null;
    parentCommentId?: string | null;
    username: string;
    userAvatar?: string;
    content: string;
    isSpoiler?: boolean;
  }): Promise<CommentItem> {
    const user = requireVerifiedAuth();
    const content = sanitizeText(input.content, 1000);
    if (!content) throw new Error('Escreva um comentário antes de enviar.');

    const id = `cmt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const normalizedChapterId = input.chapterId || null;
    const normalizedParentId = input.parentCommentId || null;
    const timestamp = nowIso();
    const item: CommentItem = {
      id,
      series_id: input.seriesId,
      chapter_id: normalizedChapterId,
      parent_comment_id: normalizedParentId,
      user_id: user.uid,
      username: input.username,
      user_avatar: input.userAvatar || '',
      content,
      is_spoiler: !!input.isSpoiler,
      status: 'VISIBLE',
      likes_count: 0,
      reply_count: 0,
      created_at: timestamp,
    };
    try {
      if (normalizedParentId) {
        const parentRef = doc(db, 'comments', normalizedParentId);
        await runTransaction(db, async (tx) => {
          const parentSnap = await tx.get(parentRef);
          if (!parentSnap.exists()) {
            throw new Error('O comentário original não foi encontrado.');
          }
          const parentData = parentSnap.data() as CommentItem;
          if (parentData.parent_comment_id) {
            throw new Error('Respostas aceitam apenas 1 nível de encadeamento.');
          }
          if (parentData.status !== 'VISIBLE') {
            throw new Error('Não é possível responder a este comentário.');
          }
          if (
            parentData.series_id !== input.seriesId ||
            (parentData.chapter_id || null) !== normalizedChapterId
          ) {
            throw new Error('A resposta deve pertencer à mesma obra e capítulo do comentário original.');
          }
          tx.set(doc(db, 'comments', id), item);
        });
      } else {
        await setDoc(doc(db, 'comments', id), item);
      }
      return item;
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message.includes('nível') ||
          error.message.includes('original') ||
          error.message.includes('responder') ||
          error.message.includes('mesma obra'))
      ) {
        throw error;
      }
      handleFirestoreError(error, OperationType.CREATE, `comments/${id}`);
    }
  },

  async updateOwnComment(
    commentId: string,
    content: string,
    isSpoiler: boolean,
  ): Promise<void> {
    requireVerifiedAuth();
    const clean = sanitizeText(content, 1000);
    if (!clean) throw new Error('O comentário não pode ficar vazio.');
    try {
      await updateDoc(doc(db, 'comments', commentId), {
        content: clean,
        is_spoiler: isSpoiler,
        updated_at: nowIso(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `comments/${commentId}`);
    }
  },

  async listAllCommentsForAdmin(maxCount = 120): Promise<CommentItem[]> {
    try {
      const snap = await getDocs(
        query(collection(db, 'comments'), orderBy('created_at', 'desc'), limit(maxCount)),
      );
      return snap.docs.map((d) => d.data() as CommentItem);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'comments');
    }
  },

  async listCommentsPage(params: {
    seriesId: string;
    chapterId?: string | null;
    parentCommentId?: string | null;
    includeModerated?: boolean;
    sortBy?: 'RECENT' | 'TOP';
    pageSize?: number;
    cursor?: FirestoreCursor;
  }): Promise<FirestorePage<CommentItem>> {
    const safeSize = Math.max(1, Math.min(100, params.pageSize ?? 20));
    const chapterId = params.chapterId ?? null;
    const parentCommentId = params.parentCommentId ?? null;
    const sortBy = params.sortBy ?? 'RECENT';
    const constraints: QueryConstraint[] = [
      where('series_id', '==', params.seriesId),
      where('chapter_id', '==', chapterId),
      where('parent_comment_id', '==', parentCommentId),
      ...(params.includeModerated
        ? []
        : parentCommentId === null
          ? [where('status', 'in', ['VISIBLE', 'DELETED'])]
          : [where('status', '==', 'VISIBLE')]),
      ...(sortBy === 'TOP'
        ? [orderBy('likes_count', 'desc'), orderBy('created_at', 'desc'), orderBy(documentId(), 'desc')]
        : [orderBy('created_at', 'desc'), orderBy(documentId(), 'desc')]),
      ...(params.cursor ? [startAfter(params.cursor)] : []),
      limit(safeSize + 1),
    ];
    try {
      const snap = await getDocs(query(collection(db, 'comments'), ...constraints));
      const page = sliceFirestorePage<CommentItem>(snap.docs, safeSize);
      if (!parentCommentId) {
        const withCounts = await Promise.all(
          page.items.map(async (item) => {
            if (item.parent_comment_id) return item;
            try {
              const countSnap = await getCountFromServer(
                query(
                  collection(db, 'comments'),
                  where('parent_comment_id', '==', item.id),
                  where('status', '==', 'VISIBLE'),
                ),
              );
              return { ...item, reply_count: countSnap.data().count };
            } catch {
              return item;
            }
          }),
        );
        const visibleItems = params.includeModerated
          ? withCounts
          : withCounts.filter((item) => item.status !== 'DELETED' || (item.reply_count || 0) > 0);
        return { ...page, items: visibleItems };
      }
      return page;
    } catch (error) {
      if (!params.includeModerated && isPermissionDenied(error)) {
        warnPublicReadPending('comments');
        return { items: [], lastDoc: null, hasMore: false };
      }
      handleFirestoreError(error, OperationType.LIST, 'comments');
    }
  },

  async listCommentReplies(
    parentCommentId: string,
    includeModerated = false,
    maxCount = 40,
  ): Promise<CommentItem[]> {
    const constraints: QueryConstraint[] = [
      where('parent_comment_id', '==', parentCommentId),
      ...(includeModerated ? [] : [where('status', '==', 'VISIBLE')]),
      orderBy('created_at', 'asc'),
      orderBy(documentId(), 'asc'),
      limit(Math.max(1, Math.min(100, maxCount))),
    ];
    try {
      const snap = await getDocs(query(collection(db, 'comments'), ...constraints));
      return snap.docs.map((d) => d.data() as CommentItem);
    } catch (error) {
      if (!includeModerated && isPermissionDenied(error)) {
        return [];
      }
      handleFirestoreError(error, OperationType.LIST, `comments?parent=${parentCommentId}`);
    }
  },

  async listUserCommentLikes(): Promise<Set<string>> {
    const user = auth.currentUser;
    if (!user || !user.emailVerified) return new Set();
    try {
      const snap = await getDocs(
        query(collection(db, 'commentLikes'), where('user_id', '==', user.uid), limit(500)),
      );
      return new Set(
        snap.docs
          .map((d) => (d.data() as { comment_id?: string }).comment_id || '')
          .filter(Boolean),
      );
    } catch {
      return new Set();
    }
  },

  async toggleCommentLike(commentId: string): Promise<{ liked: boolean; likesCount: number }> {
    const user = requireVerifiedAuth();
    const commentRef = doc(db, 'comments', commentId);
    const likeRef = doc(db, 'commentLikes', `${commentId}_${user.uid}`);
    try {
      return await runTransaction(db, async (tx) => {
        const [commentSnap, likeSnap] = await Promise.all([
          tx.get(commentRef),
          tx.get(likeRef),
        ]);
        if (!commentSnap.exists()) {
          throw new Error('Comentário não encontrado.');
        }
        const commentData = commentSnap.data() as CommentItem;
        if (commentData.status !== 'VISIBLE') {
          throw new Error('Não é possível curtir um comentário removido ou oculto.');
        }
        const currentLikes = Math.max(0, Number(commentData.likes_count || 0));
        if (likeSnap.exists()) {
          const nextLikes = Math.max(0, currentLikes - 1);
          tx.delete(likeRef);
          tx.update(commentRef, { likes_count: nextLikes, updated_at: nowIso() });
          return { liked: false, likesCount: nextLikes };
        }
        const nextLikes = currentLikes + 1;
        tx.set(likeRef, {
          comment_id: commentId,
          user_id: user.uid,
          created_at: nowIso(),
        });
        tx.update(commentRef, { likes_count: nextLikes, updated_at: nowIso() });
        return { liked: true, likesCount: nextLikes };
      });
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message.includes('não encontrado') || error.message.includes('Não é possível curtir'))
      ) {
        throw error;
      }
      handleFirestoreError(error, OperationType.UPDATE, `comments/${commentId}`);
    }
  },

  async moderateComment(
    commentId: string,
    status: 'VISIBLE' | 'HIDDEN' | 'DELETED',
    moderationNote?: string,
  ): Promise<void> {
    requireVerifiedAuth();
    const note = sanitizeText(moderationNote || '', 300);
    try {
      const payload: Record<string, unknown> = {
        status,
        updated_at: nowIso(),
      };
      if (status === 'DELETED') {
        payload.content = '[Comentário removido]';
        payload.is_spoiler = false;
      }
      if (note) payload.moderation_note = note;
      await updateDoc(doc(db, 'comments', commentId), payload);
      await this.appendAuditLog({
        action: 'COMMENT_MODERATE',
        targetType: 'COMMENT',
        targetId: commentId,
        result: 'SUCCESS',
        details: `Status do comentário alterado para ${status}${note ? ` — ${note}` : ''}`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `comments/${commentId}`);
    }
  },

  async toggleCommentSpoiler(commentId: string, isSpoiler: boolean): Promise<void> {
    requireVerifiedAuth();
    try {
      await updateDoc(doc(db, 'comments', commentId), {
        is_spoiler: isSpoiler,
        updated_at: nowIso(),
      });
      await this.appendAuditLog({
        action: 'COMMENT_SPOILER_FLAG',
        targetType: 'COMMENT',
        targetId: commentId,
        result: 'SUCCESS',
        details: `Marcação de spoiler definida como ${isSpoiler ? 'ativa' : 'removida'}`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `comments/${commentId}`);
    }
  },

  async deleteComment(
    commentId: string,
    _parentCommentId?: string | null,
  ): Promise<'DELETED' | 'SOFT_DELETED' | 'NOOP'> {
    requireVerifiedAuth();
    try {
      let outcome: 'DELETED' | 'SOFT_DELETED' | 'NOOP' = 'DELETED';
      if (_parentCommentId) {
        const commentRef = doc(db, 'comments', commentId);
        outcome = await runTransaction(db, async (tx) => {
          const commentSnap = await tx.get(commentRef);
          if (!commentSnap.exists()) {
            return 'NOOP' as const;
          }
          tx.delete(commentRef);
          return 'DELETED' as const;
        });
      } else {
        const commentRef = doc(db, 'comments', commentId);
        outcome = await runTransaction(db, async (tx) => {
          const snap = await tx.get(commentRef);
          if (!snap.exists()) return 'NOOP' as const;
          tx.update(commentRef, {
            content: '[Comentário removido]',
            is_spoiler: false,
            status: 'DELETED',
            updated_at: nowIso(),
          });
          return 'SOFT_DELETED' as const;
        });
      }
      if (outcome !== 'NOOP') {
        await this.appendAuditLog({
          action: outcome === 'SOFT_DELETED' ? 'COMMENT_SOFT_DELETE' : 'COMMENT_DELETE',
          targetType: 'COMMENT',
          targetId: commentId,
          result: 'SUCCESS',
          details:
            outcome === 'SOFT_DELETED'
              ? `Comentário ${commentId} marcado como removido (respostas preservadas)`
              : `Comentário ${commentId} excluído permanentemente`,
        });
      }
      return outcome;
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `comments/${commentId}`);
    }
  },

  async listReports(maxCount = 100): Promise<ReportItem[]> {
    try {
      const snap = await getDocs(query(collection(db, 'reports'), limit(maxCount)));
      return snap.docs
        .map((d) => d.data() as ReportItem)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'reports');
    }
  },

  async createReport(input: {
    reporterUsername: string;
    targetType: 'COMMENT' | 'SERIES' | 'CHAPTER';
    targetId: string;
    seriesId?: string;
    reason: string;
  }): Promise<void> {
    const user = requireVerifiedAuth();
    const id = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const report: ReportItem = {
      id,
      reporter_id: user.uid,
      reporter_username: input.reporterUsername,
      target_type: input.targetType,
      target_id: input.targetId,
      series_id: input.seriesId,
      reason: sanitizeText(input.reason, 500),
      status: 'OPEN',
      created_at: nowIso(),
    };
    try {
      await setDoc(doc(db, 'reports', id), report);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `reports/${id}`);
    }
  },

  async resolveReport(
    reportId: string,
    status: 'RESOLVED' | 'DISMISSED',
    resolutionNote?: string,
  ): Promise<void> {
    const actor = requireVerifiedAuth();
    const note = sanitizeText(resolutionNote || '', 500);
    try {
      const payload: Record<string, unknown> = {
        status,
        resolved_by: actor.uid,
        updated_at: nowIso(),
      };
      if (note) payload.resolution_note = note;
      await updateDoc(doc(db, 'reports', reportId), payload);
      await this.appendAuditLog({
        action: 'REPORT_RESOLVE',
        targetType: 'REPORT',
        targetId: reportId,
        result: 'SUCCESS',
        details: `Denúncia marcada como ${status}${note ? ` — ${note}` : ''}`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `reports/${reportId}`);
    }
  },

  async listSuggestions(): Promise<SuggestionItem[]> {
    try {
      const snap = await getDocs(query(collection(db, 'suggestions'), limit(120)));
      const suggestions = snap.docs.map((d) => d.data() as SuggestionItem);
      const currentUid = auth.currentUser?.uid;
      let votedIds = new Set<string>();
      if (currentUid && auth.currentUser?.emailVerified) {
        try {
          const votesSnap = await getDocs(
            query(collection(db, 'suggestionVotes'), where('user_id', '==', currentUid), limit(150)),
          );
          votedIds = new Set(votesSnap.docs.map((v) => String(v.data().suggestion_id)));
        } catch {
          // ignore
        }
      }
      return suggestions
        .map((s) => ({ ...s, voted_by_me: votedIds.has(s.id) }))
        .sort((a, b) => b.votes_count - a.votes_count || b.created_at.localeCompare(a.created_at));
    } catch (error) {
      if (isPermissionDenied(error)) {
        warnPublicReadPending('suggestions');
        return [];
      }
      handleFirestoreError(error, OperationType.LIST, 'suggestions');
    }
  },

  async createSuggestion(input: {
    username: string;
    title: string;
    description: string;
    category: 'OBRA' | 'RECURSO' | 'CORRECAO';
  }): Promise<SuggestionItem> {
    const user = requireVerifiedAuth();
    const id = `sug_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const ts = nowIso();
    const suggestion: SuggestionItem = {
      id,
      user_id: user.uid,
      username: input.username,
      title: sanitizeText(input.title, 120),
      description: sanitizeText(input.description, 1500),
      category: input.category,
      status: 'PENDENTE',
      votes_count: 1,
      created_at: ts,
      updated_at: ts,
    };
    try {
      await setDoc(doc(db, 'suggestions', id), suggestion);
      await setDoc(doc(db, 'suggestionVotes', `${id}_${user.uid}`), {
        suggestion_id: id,
        user_id: user.uid,
        created_at: ts,
      });
      return { ...suggestion, voted_by_me: true };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `suggestions/${id}`);
    }
  },

  async voteSuggestion(suggestionId: string): Promise<boolean> {
    const user = requireVerifiedAuth();
    const voteDocId = `${suggestionId}_${user.uid}`;
    try {
      return await runTransaction(db, async (tx) => {
        const sugRef = doc(db, 'suggestions', suggestionId);
        const voteRef = doc(db, 'suggestionVotes', voteDocId);
        const [sugSnap, voteSnap] = await Promise.all([tx.get(sugRef), tx.get(voteRef)]);
        if (!sugSnap.exists()) throw new Error('Sugestão não encontrada.');
        const currentVotes = Number(sugSnap.data().votes_count || 0);
        if (voteSnap.exists()) {
          tx.delete(voteRef);
          tx.update(sugRef, {
            votes_count: Math.max(0, currentVotes - 1),
            updated_at: nowIso(),
          });
          return false;
        } else {
          tx.set(voteRef, {
            suggestion_id: suggestionId,
            user_id: user.uid,
            created_at: nowIso(),
          });
          tx.update(sugRef, {
            votes_count: currentVotes + 1,
            updated_at: nowIso(),
          });
          return true;
        }
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `suggestions/${suggestionId}`);
    }
  },

  async updateSuggestionAdmin(
    suggestionId: string,
    status: SuggestionItem['status'],
    adminResponse?: string,
  ): Promise<void> {
    requireVerifiedAuth();
    try {
      await updateDoc(doc(db, 'suggestions', suggestionId), {
        status,
        admin_response: sanitizeText(adminResponse || '', 500),
        updated_at: nowIso(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `suggestions/${suggestionId}`);
    }
  },

  async deleteSuggestion(suggestionId: string): Promise<void> {
    requireVerifiedAuth();
    try {
      await deleteDoc(doc(db, 'suggestions', suggestionId));
      await this.appendAuditLog({
        action: 'SUGGESTION_DELETE',
        targetType: 'SUGGESTION',
        targetId: suggestionId,
        result: 'SUCCESS',
        details: `Sugestão ${suggestionId} removida pela moderação`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `suggestions/${suggestionId}`);
    }
  },

  // =========================================================================
  // Upload Jobs, Audit Logs & Platform Settings
  // =========================================================================
  async listProcessingUploads(): Promise<ProcessingUploadJob[]> {
    try {
      const snap = await getDocs(query(collection(db, 'uploads'), limit(60)));
      return snap.docs
        .map((d) => d.data() as ProcessingUploadJob)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'uploads');
    }
  },

  async upsertProcessingUpload(job: ProcessingUploadJob): Promise<void> {
    try {
      await setDoc(doc(db, 'uploads', job.id), { ...job, updated_at: nowIso() });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `uploads/${job.id}`);
    }
  },

  async listAuditLogs(maxCount = 200): Promise<AuditLogItem[]> {
    try {
      const snap = await getDocs(query(collection(db, 'auditLogs'), limit(maxCount)));
      return snap.docs
        .map((d) => d.data() as AuditLogItem)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'auditLogs');
    }
  },

  async listAuditLogsPage(
    pageSize = 50,
    cursor: FirestoreCursor = null,
  ): Promise<FirestorePage<AuditLogItem>> {
    const safeSize = Math.max(1, Math.min(200, pageSize));
    const constraints: QueryConstraint[] = [
      orderBy('created_at', 'desc'),
      orderBy(documentId(), 'desc'),
      ...(cursor ? [startAfter(cursor)] : []),
      limit(safeSize + 1),
    ];
    try {
      const snap = await getDocs(query(collection(db, 'auditLogs'), ...constraints));
      return sliceFirestorePage<AuditLogItem>(snap.docs, safeSize);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'auditLogs');
    }
  },

  async appendAuditLog(input: {
    action: string;
    targetType: string;
    targetId: string;
    result?: 'SUCCESS' | 'FAILURE';
    details: string;
    actorRole?: UserRole;
  }): Promise<void> {
    const user = auth.currentUser;
    if (!user || !user.emailVerified) return;
    let role: UserRole = input.actorRole || 'READER';
    if (!input.actorRole) {
      try {
        const tokenRes = await user.getIdTokenResult(false);
        const isClaimOwner = tokenRes.claims.owner === true;
        role = await this.resolveUserRole(user.uid, isClaimOwner);
      } catch {
        role = 'READER';
      }
    }
    if (role === 'READER') return;
    const id = `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    try {
      await setDoc(doc(db, 'auditLogs', id), {
        id,
        actor_uid: user.uid,
        actor_email: user.email || '',
        actor_role: role,
        action: sanitizeText(input.action, 80),
        target_type: sanitizeText(input.targetType, 40),
        target_id: sanitizeText(input.targetId, 128),
        result: input.result || 'SUCCESS',
        details: sanitizeText(input.details, 450),
        created_at: nowIso(),
      });
    } catch {
      // Never break user flow if audit write fails
    }
  },

  async getAppSettings(): Promise<AppSettings> {
    const defaults: AppSettings = {
      id: 'platform',
      maintenance_mode: false,
      allow_new_registrations: true,
      adSenseReady: false,
      offline_downloads_enabled: false,
      comments_enabled: true,
      institutional_notice: '',
      updated_at: nowIso(),
    };
    try {
      const snap = await getDoc(doc(db, 'appSettings', 'platform'));
      if (!snap.exists()) return defaults;
      return { ...defaults, ...(snap.data() as Partial<AppSettings>) };
    } catch {
      return defaults;
    }
  },

  async saveAppSettings(
    patch: Partial<AppSettings>,
    expectedUpdatedAt?: string,
  ): Promise<AppSettings> {
    const actor = requireVerifiedAuth();
    const snap = await getDoc(doc(db, 'appSettings', 'platform'));
    const existing = snap.exists() ? (snap.data() as Partial<AppSettings>) : null;
    if (expectedUpdatedAt && existing?.updated_at && existing.updated_at !== expectedUpdatedAt) {
      throw new Error(
        'As configurações foram alteradas em outra sessão. Recarregue antes de salvar novamente.',
      );
    }
    const defaults: AppSettings = {
      id: 'platform',
      maintenance_mode: false,
      allow_new_registrations: true,
      adSenseReady: false,
      offline_downloads_enabled: false,
      comments_enabled: true,
      institutional_notice: '',
      updated_at: nowIso(),
    };
    const next: AppSettings = {
      ...defaults,
      ...(existing || {}),
      ...patch,
      id: 'platform',
      institutional_notice: sanitizeText(
        patch.institutional_notice ?? existing?.institutional_notice ?? '',
        300,
      ),
      updated_at: nowIso(),
      updated_by: actor.uid,
    };
    try {
      await setDoc(doc(db, 'appSettings', 'platform'), next);
      await this.appendAuditLog({
        action: 'PLATFORM_SETTINGS_UPDATE',
        targetType: 'APP_SETTINGS',
        targetId: 'platform',
        result: 'SUCCESS',
        details: `Configurações atualizadas (${Object.keys(patch).join(', ')})`,
      });
      return next;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'appSettings/platform');
    }
  },

  async getAdminOverviewCounts(): Promise<{
    seriesCount: number | null;
    chaptersCount: number | null;
    usersCount: number | null;
    openReportsCount: number | null;
    failedUploadsCount: number | null;
  }> {
    const safeCount = async (q: ReturnType<typeof query>) => {
      try {
        const res = await getCountFromServer(q);
        return res.data().count;
      } catch {
        return null;
      }
    };
    const [seriesCount, chaptersCount, usersCount, openReportsCount, failedUploadsCount] =
      await Promise.all([
        safeCount(query(collection(db, 'series'))),
        safeCount(query(collection(db, 'chapters'))),
        safeCount(query(collection(db, 'users'))),
        safeCount(query(collection(db, 'reports'), where('status', '==', 'OPEN'))),
        safeCount(query(collection(db, 'uploads'), where('stage', '==', 'FAILED'))),
      ]);
    return { seriesCount, chaptersCount, usersCount, openReportsCount, failedUploadsCount };
  },

  async runSystemHealthChecks(options: {
    hasOwnerClaim: boolean;
    role: UserRole;
    isStaff?: boolean;
  }): Promise<SystemHealthSnapshot> {
    const checks: SystemHealthCheck[] = [];
    const currentUser = auth.currentUser;

    // 1. Auth & Custom Claim check
    checks.push({
      id: 'auth',
      label: 'Firebase Authentication',
      status: currentUser?.emailVerified ? 'OK' : 'ERROR',
      detail: currentUser?.emailVerified
        ? `Sessão verificada · Papel ativo: ${options.role}`
        : 'Usuário sem sessão verificada.',
    });

    checks.push({
      id: 'owner-claim',
      label: 'Custom Claim OWNER (Admin SDK)',
      status: options.hasOwnerClaim ? 'OK' : 'WARN',
      detail: options.hasOwnerClaim
        ? 'Claim owner: true verificada no ID Token.'
        : 'Sessão sem claim owner: true (privilégio exclusivo do proprietário principal via Admin SDK).',
    });

    // 2. Firestore real read check
    const fsStart = performance.now();
    try {
      await getDoc(doc(db, 'appSettings', 'platform'));
      checks.push({
        id: 'firestore',
        label: 'Cloud Firestore (Leitura real)',
        status: 'OK',
        latencyMs: Math.round(performance.now() - fsStart),
        detail: `Leitura concluída no banco ${APP_METADATA.firestoreDatabaseId}.`,
      });
    } catch (err) {
      checks.push({
        id: 'firestore',
        label: 'Cloud Firestore (Leitura real)',
        status: 'ERROR',
        latencyMs: Math.round(performance.now() - fsStart),
        detail: err instanceof Error ? err.message : 'Falha ao consultar Firestore.',
      });
    }

    // 3. Storage bucket config check (honest note: Storage rules need manual deploy)
    checks.push({
      id: 'storage',
      label: 'Firebase Storage (Configuração)',
      status: APP_METADATA.storageBucket ? 'WARN' : 'ERROR',
      detail: APP_METADATA.storageBucket
        ? `Bucket ${APP_METADATA.storageBucket} configurado. Teste de escrita real ocorre no upload de capa/PDF; publicação de storage.rules é manual.`
        : 'Bucket não configurado em firebase-applet-config.json.',
    });

    // 4. Recent uploads & reports (only query when caller holds verified staff privileges)
    let recentUploadFailures = 0;
    let openReports = 0;
    if (options.isStaff === false) {
      checks.push({
        id: 'uploads-pipeline',
        label: 'Pipeline PDF.js / Uploads',
        status: 'WARN',
        detail:
          'Aguardando Custom Claim owner: true (ou papel de equipe) para consultar falhas de upload e denúncias.',
      });
    } else {
      try {
        const [uploadsSnap, reportsSnap] = await Promise.all([
          getDocs(query(collection(db, 'uploads'), where('stage', '==', 'FAILED'), limit(50))),
          getDocs(query(collection(db, 'reports'), where('status', '==', 'OPEN'), limit(50))),
        ]);
        recentUploadFailures = uploadsSnap.size;
        openReports = reportsSnap.size;
        checks.push({
          id: 'uploads-pipeline',
          label: 'Pipeline PDF.js / Uploads',
          status: recentUploadFailures > 0 ? 'WARN' : 'OK',
          detail:
            recentUploadFailures > 0
              ? `${recentUploadFailures} upload(s) com falha registrados.`
              : 'Nenhuma falha recente de processamento PDF.',
        });
      } catch {
        checks.push({
          id: 'uploads-pipeline',
          label: 'Pipeline PDF.js / Uploads',
          status: 'WARN',
          detail: 'Sem permissão ou indisponível para consultar falhas de upload.',
        });
      }
    }

    return {
      checkedAt: nowIso(),
      appVersion: APP_METADATA.version,
      projectId: APP_METADATA.projectId,
      databaseId: APP_METADATA.firestoreDatabaseId,
      storageBucket: APP_METADATA.storageBucket,
      checks,
      recentUploadFailures,
      openReports,
    };
  },
};
