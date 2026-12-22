import { readFileSync } from 'node:fs';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getBytes, ref, uploadBytes } from 'firebase/storage';

const projectId = 'yomi-comics';
const testEnv = await initializeTestEnvironment({
  projectId,
  firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  storage: { rules: readFileSync('storage.rules', 'utf8') },
});

const now = new Date().toISOString();

try {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'users', 'active'), {
      id: 'active',
      uid: 'active',
      username: 'active_user',
      first_name: 'Active',
      last_name: 'User',
      full_name: 'Active User',
      email: 'active@example.com',
      phone: '',
      role: 'READER',
      status: 'ACTIVE',
      created_at: now,
    });
    await setDoc(doc(db, 'users', 'other'), {
      id: 'other',
      uid: 'other',
      username: 'other_user',
      first_name: 'Other',
      last_name: 'User',
      full_name: 'Other User',
      email: 'other@example.com',
      phone: '',
      role: 'READER',
      status: 'ACTIVE',
      created_at: now,
    });
    // Legacy user document without `id` field
    await setDoc(doc(db, 'users', 'legacy'), {
      uid: 'legacy',
      username: 'legacy_user',
      first_name: 'Legacy',
      last_name: 'User',
      full_name: 'Legacy User',
      email: 'legacy@example.com',
      phone: '',
      role: 'READER',
      status: 'ACTIVE',
      created_at: now,
    });
    await setDoc(doc(db, 'users', 'suspended'), {
      id: 'suspended',
      uid: 'suspended',
      username: 'suspended_user',
      first_name: 'Suspended',
      last_name: 'User',
      full_name: 'Suspended User',
      email: 'suspended@example.com',
      phone: '',
      role: 'READER',
      status: 'SUSPENDED',
      created_at: now,
    });
    await setDoc(doc(db, 'users', 'banned'), {
      id: 'banned',
      uid: 'banned',
      username: 'banned_user',
      first_name: 'Banned',
      last_name: 'User',
      full_name: 'Banned User',
      email: 'banned@example.com',
      phone: '',
      role: 'READER',
      status: 'BANNED',
      created_at: now,
    });
    await setDoc(doc(db, 'users', 'owner-suspended'), {
      id: 'owner-suspended',
      uid: 'owner-suspended',
      username: 'owner_suspended',
      first_name: 'Suspended',
      last_name: 'Owner',
      full_name: 'Suspended Owner',
      email: 'jonjoaoneves@gmail.com',
      phone: '',
      role: 'OWNER',
      status: 'SUSPENDED',
      created_at: now,
    });
    await setDoc(doc(db, 'staffInvites', 'editor@example.com'), {
      email: 'editor@example.com',
      role: 'EDITOR',
      invited_by: 'owner',
      created_at: now,
      expires_at_ms: Date.now() + 60 * 60 * 1000,
    });
    await setDoc(doc(db, 'chapters', 'ch-free'), {
      id: 'ch-free',
      series_id: 'series-1',
      number: 1,
      title: 'Capítulo Livre',
      pages_count: 1,
      published: true,
      access_tier: 'FREE',
      created_at: now,
    });
    await setDoc(doc(db, 'chapters', 'ch-draft'), {
      id: 'ch-draft',
      series_id: 'series-1',
      number: 2,
      title: 'Rascunho',
      pages_count: 1,
      published: false,
      access_tier: 'FREE',
      created_at: now,
    });
    await setDoc(doc(db, 'chapters', 'ch-sub'), {
      id: 'ch-sub',
      series_id: 'series-1',
      number: 3,
      title: 'Capítulo Assinantes',
      pages_count: 1,
      published: true,
      access_tier: 'SUBSCRIBER',
      created_at: now,
    });
    await setDoc(doc(db, 'comments', 'hidden-1'), {
      id: 'hidden-1',
      series_id: 'series-1',
      chapter_id: null,
      parent_comment_id: null,
      user_id: 'other',
      username: 'other_user',
      content: 'Conteúdo oculto pela moderação',
      is_spoiler: false,
      status: 'HIDDEN',
      likes_count: 0,
      reply_count: 0,
      created_at: now,
    });
  });

  const verified = testEnv.authenticatedContext('active', {
    email: 'active@example.com',
    email_verified: true,
  });
  const other = testEnv.authenticatedContext('other', {
    email: 'other@example.com',
    email_verified: true,
  });
  const legacy = testEnv.authenticatedContext('legacy', {
    email: 'legacy@example.com',
    email_verified: true,
  });
  const unverified = testEnv.authenticatedContext('active', {
    email: 'active@example.com',
    email_verified: false,
  });
  const suspended = testEnv.authenticatedContext('suspended', {
    email: 'suspended@example.com',
    email_verified: true,
  });
  const banned = testEnv.authenticatedContext('banned', {
    email: 'banned@example.com',
    email_verified: true,
  });
  const owner = testEnv.authenticatedContext('owner', {
    email: 'jonjoaoneves@gmail.com',
    email_verified: true,
    owner: true,
  });
  const suspendedOwner = testEnv.authenticatedContext('owner-suspended', {
    email: 'jonjoaoneves@gmail.com',
    email_verified: true,
    owner: true,
  });
  const newUser = testEnv.authenticatedContext('newuser', {
    email: 'newuser@example.com',
    email_verified: true,
  });
  const unverifiedNewUser = testEnv.authenticatedContext('new-user-unverified', {
    email: 'new-user-unverified@example.com',
    email_verified: false,
  });
  const invitedEditor = testEnv.authenticatedContext('invited-editor', {
    email: 'editor@example.com',
    email_verified: true,
  });

  const newUserProfile = {
    id: 'newuser',
    uid: 'newuser',
    username: 'new_user',
    first_name: 'New',
    last_name: 'User',
    full_name: 'New User',
    email: 'newuser@example.com',
    phone: '',
    role: 'READER',
    status: 'ACTIVE',
    reading_time_minutes: 0,
    chapters_read_count: 0,
    created_at: now,
  };

  // --- Users & RBAC ---
  await assertSucceeds(setDoc(doc(newUser.firestore(), 'users', 'newuser'), newUserProfile));
  await assertFails(
    setDoc(doc(newUser.firestore(), 'users', 'newuser'), {
      ...newUserProfile,
      role: 'ADMIN',
    }),
  );
  await assertFails(
    setDoc(doc(newUser.firestore(), 'users', 'other-user'), {
      ...newUserProfile,
      id: 'other-user',
      uid: 'other-user',
    }),
  );
  await assertSucceeds(
    setDoc(doc(owner.firestore(), 'users', 'owner'), {
      id: 'owner',
      uid: 'owner',
      username: 'admin',
      first_name: 'Root',
      last_name: 'Owner',
      full_name: 'Root Owner',
      email: 'jonjoaoneves@gmail.com',
      phone: '',
      role: 'OWNER',
      status: 'ACTIVE',
      reading_time_minutes: 0,
      chapters_read_count: 0,
      created_at: now,
    }),
  );
  await assertSucceeds(
    setDoc(doc(invitedEditor.firestore(), 'users', 'invited-editor'), {
      ...newUserProfile,
      id: 'invited-editor',
      uid: 'invited-editor',
      username: 'editor_user',
      email: 'editor@example.com',
      role: 'EDITOR',
    }),
  );
  await assertFails(
    setDoc(doc(unverifiedNewUser.firestore(), 'users', 'new-user-unverified'), {
      ...newUserProfile,
      id: 'new-user-unverified',
      uid: 'new-user-unverified',
      username: 'unverified_user',
      email: 'new-user-unverified@example.com',
    }),
  );
  await assertFails(
    updateDoc(doc(verified.firestore(), 'users', 'active'), {
      role: 'OWNER',
      status: 'BANNED',
    }),
  );
  // Legacy doc without `id` stays updatable on allowed profile fields
  await assertSucceeds(
    updateDoc(doc(legacy.firestore(), 'users', 'legacy'), {
      bio: 'Perfil legado atualizado com sucesso.',
      updated_at: now,
    }),
  );
  await assertFails(
    updateDoc(doc(legacy.firestore(), 'users', 'legacy'), {
      role: 'ADMIN',
    }),
  );

  // --- Private documents: own writes succeed, suspended/banned & cross-user overwrites fail ---
  await assertSucceeds(
    setDoc(doc(verified.firestore(), 'readingProgress', 'active-progress'), {
      id: 'active-progress',
      user_id: 'active',
      series_id: 'series-1',
      chapter_id: 'ch-free',
      page: 1,
      total_pages: 1,
      percentage: 100,
      scroll_position: 0.5,
      reading_mode: 'LTR',
      completed: false,
      last_read_at: now,
    }),
  );
  await assertFails(
    setDoc(doc(other.firestore(), 'readingProgress', 'active-progress'), {
      id: 'active-progress',
      user_id: 'other',
      series_id: 'series-1',
      chapter_id: 'ch-free',
      page: 1,
      total_pages: 1,
      percentage: 100,
      scroll_position: 0.1,
      reading_mode: 'LTR',
      completed: false,
      last_read_at: now,
    }),
  );
  await assertFails(
    setDoc(doc(suspended.firestore(), 'readingProgress', 'suspended-progress'), {
      id: 'suspended-progress',
      user_id: 'suspended',
      series_id: 'series-1',
      chapter_id: 'ch-free',
      page: 1,
      total_pages: 1,
      percentage: 100,
      scroll_position: 0.5,
      reading_mode: 'LTR',
      completed: false,
      last_read_at: now,
    }),
  );
  await assertFails(
    setDoc(doc(banned.firestore(), 'readingProgress', 'banned-progress'), {
      id: 'banned-progress',
      user_id: 'banned',
      series_id: 'series-1',
      chapter_id: 'ch-free',
      page: 1,
      total_pages: 1,
      percentage: 100,
      scroll_position: 0.5,
      reading_mode: 'LTR',
      completed: false,
      last_read_at: now,
    }),
  );

  await assertSucceeds(
    setDoc(doc(verified.firestore(), 'bookmarks', 'active-bm'), {
      id: 'active-bm',
      user_id: 'active',
      series_id: 'series-1',
      chapter_id: 'ch-free',
      chapter_number: 1,
      page_number: 1,
      created_at: now,
    }),
  );
  await assertFails(
    setDoc(doc(other.firestore(), 'bookmarks', 'active-bm'), {
      id: 'active-bm',
      user_id: 'other',
      series_id: 'series-1',
      chapter_id: 'ch-free',
      chapter_number: 1,
      page_number: 1,
      created_at: now,
    }),
  );

  await assertSucceeds(
    setDoc(doc(verified.firestore(), 'pageNotes', 'active-note'), {
      id: 'active-note',
      user_id: 'active',
      series_id: 'series-1',
      chapter_id: 'ch-free',
      page_number: 1,
      text: 'Nota privada',
      created_at: now,
      updated_at: now,
    }),
  );
  await assertFails(
    setDoc(doc(other.firestore(), 'pageNotes', 'active-note'), {
      id: 'active-note',
      user_id: 'other',
      series_id: 'series-1',
      chapter_id: 'ch-free',
      page_number: 1,
      text: 'Tentativa de sobrescrita',
      created_at: now,
      updated_at: now,
    }),
  );

  await assertSucceeds(
    setDoc(doc(verified.firestore(), 'collections', 'active-col'), {
      id: 'active-col',
      user_id: 'active',
      name: 'Favoritos',
      items: ['series-1'],
      is_public: false,
      created_at: now,
    }),
  );
  await assertFails(
    setDoc(doc(other.firestore(), 'collections', 'active-col'), {
      id: 'active-col',
      user_id: 'other',
      name: 'Sequestro',
      items: [],
      is_public: false,
      created_at: now,
    }),
  );

  // --- Comments, replies, soft-delete tombstones & likes ---
  await assertSucceeds(
    setDoc(doc(verified.firestore(), 'comments', 'comment-1'), {
      id: 'comment-1',
      series_id: 'series-1',
      chapter_id: null,
      parent_comment_id: null,
      user_id: 'active',
      username: 'active_user',
      content: 'Comentário válido',
      is_spoiler: false,
      status: 'VISIBLE',
      likes_count: 0,
      reply_count: 0,
      created_at: now,
    }),
  );
  await assertFails(
    updateDoc(doc(verified.firestore(), 'comments', 'comment-1'), {
      reply_count: 999,
    }),
  );
  // Cross-scope reply must fail
  await assertFails(
    setDoc(doc(other.firestore(), 'comments', 'reply-wrong-scope'), {
      id: 'reply-wrong-scope',
      series_id: 'series-2',
      chapter_id: null,
      parent_comment_id: 'comment-1',
      user_id: 'other',
      username: 'other_user',
      content: 'Resposta fora de escopo',
      is_spoiler: false,
      status: 'VISIBLE',
      likes_count: 0,
      reply_count: 0,
      created_at: now,
    }),
  );
  await assertSucceeds(
    setDoc(doc(verified.firestore(), 'comments', 'reply-1'), {
      id: 'reply-1',
      series_id: 'series-1',
      chapter_id: null,
      parent_comment_id: 'comment-1',
      user_id: 'active',
      username: 'active_user',
      content: 'Resposta válida',
      is_spoiler: false,
      status: 'VISIBLE',
      likes_count: 0,
      reply_count: 0,
      created_at: now,
    }),
  );
  await assertSucceeds(
    updateDoc(doc(verified.firestore(), 'comments', 'reply-1'), {
      content: 'Resposta atualizada',
      updated_at: now,
    }),
  );

  // Atomic comment like + duplicate denial
  const likeBatch = writeBatch(other.firestore());
  likeBatch.set(doc(other.firestore(), 'commentLikes', 'comment-1_other'), {
    comment_id: 'comment-1',
    user_id: 'other',
    created_at: now,
  });
  likeBatch.update(doc(other.firestore(), 'comments', 'comment-1'), {
    likes_count: 1,
    updated_at: now,
  });
  await assertSucceeds(likeBatch.commit());

  await assertFails(
    setDoc(doc(other.firestore(), 'commentLikes', 'comment-1_other'), {
      comment_id: 'comment-1',
      user_id: 'other',
      created_at: now,
    }),
  );

  // Soft-delete must scrub content & spoiler flag
  await assertFails(
    updateDoc(doc(verified.firestore(), 'comments', 'comment-1'), {
      status: 'DELETED',
      content: 'Texto original não removido',
      updated_at: now,
    }),
  );
  await assertSucceeds(
    updateDoc(doc(verified.firestore(), 'comments', 'comment-1'), {
      status: 'DELETED',
      content: '[Comentário removido]',
      is_spoiler: false,
      updated_at: now,
    }),
  );

  // Readers can list top-level VISIBLE + DELETED tombstones, not HIDDEN
  await assertSucceeds(
    getDocs(
      query(
        collection(other.firestore(), 'comments'),
        where('series_id', '==', 'series-1'),
        where('chapter_id', '==', null),
        where('parent_comment_id', '==', null),
        where('status', 'in', ['VISIBLE', 'DELETED']),
      ),
    ),
  );
  await assertFails(getDoc(doc(other.firestore(), 'comments', 'hidden-1')));
  await assertFails(
    setDoc(doc(other.firestore(), 'commentLikes', 'comment-1_other'), {
      comment_id: 'comment-1',
      user_id: 'other',
      created_at: now,
    }),
  );
  await assertFails(
    setDoc(doc(other.firestore(), 'comments', 'reply-on-deleted'), {
      id: 'reply-on-deleted',
      series_id: 'series-1',
      chapter_id: null,
      parent_comment_id: 'comment-1',
      user_id: 'other',
      username: 'other_user',
      content: 'Não pode responder removido',
      is_spoiler: false,
      status: 'VISIBLE',
      likes_count: 0,
      reply_count: 0,
      created_at: now,
    }),
  );

  // Deleting reply succeeds
  await assertSucceeds(deleteDoc(doc(verified.firestore(), 'comments', 'reply-1')));

  // --- Suggestion votes ---
  await assertFails(
    setDoc(doc(verified.firestore(), 'suggestionVotes', 'missing_active'), {
      suggestion_id: 'missing',
      user_id: 'active',
      created_at: now,
    }),
  );

  // --- Chapter pages & unverified read denial ---
  await assertFails(getDoc(doc(unverified.firestore(), 'chapterPages', 'ch-free')));

  // --- Storage rules (covers + chapter pages with isChapterInSeries) ---
  await assertSucceeds(
    uploadBytes(
      ref(owner.storage(), 'series/series-1/covers/cover.webp'),
      new Uint8Array([0, 1, 2]),
      { contentType: 'image/webp' },
    ),
  );
  await assertFails(
    uploadBytes(
      ref(verified.storage(), 'series/series-1/covers/cover.webp'),
      new Uint8Array([0, 1, 2]),
      { contentType: 'image/webp' },
    ),
  );
  await assertFails(
    uploadBytes(
      ref(suspendedOwner.storage(), 'series/series-1/covers/cover.webp'),
      new Uint8Array([0, 1, 2]),
      { contentType: 'image/webp' },
    ),
  );

  await assertSucceeds(
    uploadBytes(
      ref(owner.storage(), 'series/series-1/chapters/ch-free/pages/001.webp'),
      new Uint8Array([1, 2, 3]),
      { contentType: 'image/webp' },
    ),
  );
  await assertSucceeds(
    uploadBytes(
      ref(owner.storage(), 'series/series-1/chapters/ch-draft/pages/001.webp'),
      new Uint8Array([1, 2, 3]),
      { contentType: 'image/webp' },
    ),
  );
  await assertSucceeds(
    uploadBytes(
      ref(owner.storage(), 'series/series-1/chapters/ch-sub/pages/001.webp'),
      new Uint8Array([1, 2, 3]),
      { contentType: 'image/webp' },
    ),
  );
  await assertSucceeds(
    uploadBytes(
      ref(owner.storage(), 'series/series-2/chapters/ch-free/pages/001.webp'),
      new Uint8Array([1, 2, 3]),
      { contentType: 'image/webp' },
    ),
  );

  await assertSucceeds(getBytes(ref(verified.storage(), 'series/series-1/chapters/ch-free/pages/001.webp')));
  await assertFails(getBytes(ref(verified.storage(), 'series/series-2/chapters/ch-free/pages/001.webp')));
  await assertFails(getBytes(ref(verified.storage(), 'series/series-1/chapters/ch-draft/pages/001.webp')));
  await assertFails(getBytes(ref(verified.storage(), 'series/series-1/chapters/ch-sub/pages/001.webp')));
  await assertFails(getBytes(ref(verified.storage(), 'series/series-1/chapters/nonexistent/pages/001.webp')));

  console.log('Behavioral Firebase rules tests completed.');
} finally {
  await testEnv.cleanup();
}
