import { readFileSync } from 'node:fs';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { ref, uploadBytes } from 'firebase/storage';

const projectId = 'yomi-comics';
const testEnv = await initializeTestEnvironment({
  projectId,
  firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  storage: { rules: readFileSync('storage.rules', 'utf8') },
});

await testEnv.withSecurityRulesDisabled(async (context) => {
  const db = context.firestore();
  await setDoc(doc(db, 'users', 'active'), {
    uid: 'active',
    username: 'active_user',
    first_name: 'Active',
    last_name: 'User',
    full_name: 'Active User',
    email: 'active@example.com',
    phone: '',
    role: 'READER',
    status: 'ACTIVE',
    created_at: new Date().toISOString(),
  });
  await setDoc(doc(db, 'users', 'suspended'), {
    uid: 'suspended',
    username: 'suspended_user',
    first_name: 'Suspended',
    last_name: 'User',
    full_name: 'Suspended User',
    email: 'suspended@example.com',
    phone: '',
    role: 'READER',
    status: 'SUSPENDED',
    created_at: new Date().toISOString(),
  });
  await setDoc(doc(db, 'users', 'banned'), {
    uid: 'banned',
    username: 'banned_user',
    first_name: 'Banned',
    last_name: 'User',
    full_name: 'Banned User',
    email: 'banned@example.com',
    phone: '',
    role: 'READER',
    status: 'BANNED',
    created_at: new Date().toISOString(),
  });
  await setDoc(doc(db, 'users', 'owner-suspended'), {
    uid: 'owner-suspended',
    username: 'owner_suspended',
    first_name: 'Suspended',
    last_name: 'Owner',
    full_name: 'Suspended Owner',
    email: 'jonjoaoneves@gmail.com',
    phone: '',
    role: 'OWNER',
    status: 'SUSPENDED',
    created_at: new Date().toISOString(),
  });
  await setDoc(doc(db, 'staffInvites', 'editor@example.com'), {
    email: 'editor@example.com',
    role: 'EDITOR',
    invited_by: 'owner',
    created_at: new Date().toISOString(),
    expires_at_ms: Date.now() + 60 * 60 * 1000,
  });
});

const verified = testEnv.authenticatedContext('active', {
  email: 'active@example.com',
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
  created_at: new Date().toISOString(),
};

await assertSucceeds(setDoc(doc(newUser.firestore(), 'users', 'newuser'), newUserProfile));
await assertSucceeds(setDoc(doc(owner.firestore(), 'users', 'owner'), {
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
  created_at: new Date().toISOString(),
}));
await assertSucceeds(setDoc(doc(invitedEditor.firestore(), 'users', 'invited-editor'), {
  ...newUserProfile,
  id: 'invited-editor',
  uid: 'invited-editor',
  username: 'editor_user',
  email: 'editor@example.com',
  role: 'EDITOR',
}));
await assertFails(setDoc(doc(unverifiedNewUser.firestore(), 'users', 'new-user-unverified'), {
  ...newUserProfile,
  id: 'new-user-unverified',
  uid: 'new-user-unverified',
  username: 'unverified_user',
  email: 'new-user-unverified@example.com',
}));
await assertFails(setDoc(doc(newUser.firestore(), 'users', 'new-user'), {
  ...newUserProfile,
  role: 'ADMIN',
}));
await assertFails(setDoc(doc(newUser.firestore(), 'users', 'other-user'), {
  ...newUserProfile,
  id: 'other-user',
  uid: 'other-user',
}));

await assertSucceeds(setDoc(doc(verified.firestore(), 'readingProgress', 'active-progress'), {
  id: 'active-progress',
  user_id: 'active',
  series_id: 'series-1',
  chapter_id: 'chapter-1',
  page: 1,
  total_pages: 1,
  percentage: 100,
  scroll_position: 0.5,
  reading_mode: 'LTR',
  completed: false,
  last_read_at: new Date().toISOString(),
}));
await assertFails(setDoc(doc(suspended.firestore(), 'readingProgress', 'suspended-progress'), {
  id: 'suspended-progress',
  user_id: 'suspended',
  series_id: 'series-1',
  chapter_id: 'chapter-1',
  page: 1,
  total_pages: 1,
  percentage: 100,
  scroll_position: 0.5,
  reading_mode: 'LTR',
  completed: false,
  last_read_at: new Date().toISOString(),
}));
await assertFails(setDoc(doc(banned.firestore(), 'readingProgress', 'banned-progress'), {
  id: 'banned-progress',
  user_id: 'banned',
  series_id: 'series-1',
  chapter_id: 'chapter-1',
  page: 1,
  total_pages: 1,
  percentage: 100,
  scroll_position: 0.5,
  reading_mode: 'LTR',
  completed: false,
  last_read_at: new Date().toISOString(),
}));

await assertSucceeds(setDoc(doc(verified.firestore(), 'comments', 'comment-1'), {
  id: 'comment-1',
  series_id: 'series-1',
  chapter_id: null,
  user_id: 'active',
  username: 'active_user',
  content: 'Comentário válido',
  is_spoiler: false,
  status: 'VISIBLE',
  likes_count: 0,
  reply_count: 0,
  created_at: new Date().toISOString(),
}));
await assertFails(updateDoc(doc(verified.firestore(), 'comments', 'comment-1'), {
  reply_count: 999,
}));
await assertSucceeds(setDoc(doc(verified.firestore(), 'comments', 'reply-1'), {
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
  created_at: new Date().toISOString(),
}));
await assertSucceeds(updateDoc(doc(verified.firestore(), 'comments', 'reply-1'), {
  content: 'Resposta atualizada',
  updated_at: new Date().toISOString(),
}));
await assertSucceeds(deleteDoc(doc(verified.firestore(), 'comments', 'reply-1')));

await assertFails(updateDoc(doc(verified.firestore(), 'users', 'active'), {
  role: 'OWNER',
  status: 'BANNED',
}));
await assertFails(getDoc(doc(unverified.firestore(), 'chapterPages', 'chapter-1')));

await assertSucceeds(uploadBytes(
  ref(owner.storage(), 'series/series-1/covers/cover.webp'),
  new Uint8Array([0, 1, 2]),
  { contentType: 'image/webp' },
));
await assertFails(uploadBytes(
  ref(verified.storage(), 'series/series-1/covers/cover.webp'),
  new Uint8Array([0, 1, 2]),
  { contentType: 'image/webp' },
));
await assertFails(uploadBytes(
  ref(suspendedOwner.storage(), 'series/series-1/covers/cover.webp'),
  new Uint8Array([0, 1, 2]),
  { contentType: 'image/webp' },
));

console.log('Behavioral Firebase rules tests completed.');
await testEnv.cleanup();
