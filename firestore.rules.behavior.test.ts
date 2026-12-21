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
