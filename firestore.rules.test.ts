/**
 * Security Specification Verification Suite for YOMI firestore.rules and storage.rules.
 * Runs static invariant assertions offline and notes when FIRESTORE_EMULATOR_HOST is absent.
 */
import fs from 'node:fs';
import assert from 'node:assert/strict';

const rulesSource = fs.readFileSync('firestore.rules', 'utf8');
const storageSource = fs.readFileSync('storage.rules', 'utf8');

// Ensure legacy typo email is completely eliminated from security rules
assert.doesNotMatch(
  rulesSource,
  /john\.joaoneves@gmail\.com/i,
  'Legacy misspelled OWNER email still found in firestore.rules',
);
assert.doesNotMatch(
  storageSource,
  /john\.joaoneves@gmail\.com/i,
  'Legacy misspelled OWNER email still found in storage.rules',
);

const firestoreAssertions: Array<{ name: string; pattern: RegExp }> = [
  { name: 'Global default deny catch-all', pattern: /match \/\{document=\*\*\}[\s\S]*allow read, write: if false;/ },
  { name: 'Verified email + Custom Claim owner==true on isRootOwner', pattern: /function isRootOwner\(\)[\s\S]*isVerifiedUser\(\)[\s\S]*request\.auth\.token\.owner == true[\s\S]*jonjoaoneves@gmail\.com/ },
  { name: 'Phone is optional for all users in isValidUserAccount', pattern: /data\.phone\.size\(\) == 0 \|\| \(data\.phone\.size\(\) >= 10 && data\.phone\.size\(\) <= 20\)/ },
  { name: 'PII isolation on users/{userId}', pattern: /match \/users\/\{userId\}[\s\S]*allow get: if isOwner\(userId\) \|\| isAdmin\(\);/ },
  { name: 'Immutable username and email on users update', pattern: /incoming\(\)\.username == existing\(\)\.username[\s\S]*incoming\(\)\.email == existing\(\)\.email/ },
  { name: 'Owner record protection helper', pattern: /function isNotOwnerRecord\(data\)[\s\S]*jonjoaoneves@gmail\.com/ },
  { name: 'Staff roles exclusive OWNER delete', pattern: /match \/staffRoles\/\{uid\}[\s\S]*allow delete: if isValidId\(uid\) && isRootOwner\(\)/ },
  { name: 'Staff invites expiration and revocation checks', pattern: /expires_at_ms[\s\S]*revoked/ },
  { name: 'Private pageNotes owner-only rule', pattern: /match \/pageNotes\/\{noteId\}[\s\S]*resource\.data\.user_id == request\.auth\.uid/ },
  { name: 'Published check on series list', pattern: /match \/series\/\{seriesId\}[\s\S]*allow list: if resource\.data\.published == true \|\| canManageCatalog\(\);/ },
  { name: 'Published chapter requires pages_count > 0', pattern: /\(!data\.published \|\| data\.pages_count > 0\)/ },
  { name: 'Published chapterPages requires non-empty pages', pattern: /\(!incoming\(\)\.published \|\| incoming\(\)\.pages\.size\(\) > 0\)/ },
  { name: 'Comment author cannot unhide moderated comment', pattern: /existing\(\)\.status == 'VISIBLE'[\s\S]*incoming\(\)\.status in \['VISIBLE', 'DELETED'\]/ },
  { name: 'Report update binds resolved_by to caller', pattern: /incoming\(\)\.resolved_by == request\.auth\.uid/ },
  { name: 'Atomic suggestion vote check via existsAfter', pattern: /existsAfter\(\/databases\/\$\(database\)\/documents\/suggestionVotes\// },
  { name: 'Ratings get restricted to owner or admin', pattern: /match \/ratings\/\{ratingId\}[\s\S]*resource\.data\.user_id == request\.auth\.uid \|\| isAdmin\(\)/ },
  { name: 'Uploads strict schema blueprint validation', pattern: /function isValidUploadJob\(data\)/ },
  { name: 'Audit logs strict schema + immutable append-only', pattern: /match \/auditLogs\/\{logId\}[\s\S]*isValidAuditLog\(incoming\(\)\)[\s\S]*allow update, delete: if false;/ },
  { name: 'Critical appSettings locked to OWNER', pattern: /match \/appSettings\/\{settingId\}[\s\S]*incoming\(\)\.maintenance_mode == existing\(\)\.maintenance_mode[\s\S]*incoming\(\)\.allow_new_registrations == existing\(\)\.allow_new_registrations/ },
  { name: 'Path ID validation helper', pattern: /function isValidId\(id\)/ },
  { name: 'Optional banner_url allowed in user profile schema and update', pattern: /'banner_url'/ },
];

const storageAssertions: Array<{ name: string; pattern: RegExp }> = [
  { name: 'Storage Custom Claim owner==true check', pattern: /request\.auth\.token\.owner == true[\s\S]*jonjoaoneves@gmail\.com/ },
  { name: 'Storage references (default) Firestore DB ID', pattern: /databases\/\(default\)\/documents\/staffRoles/ },
  { name: 'Storage protects unpublished chapter pages', pattern: /isChapterPublished\(chapterId\)/ },
  { name: 'Storage default deny catch-all', pattern: /match \/\{allPaths=\*\*\}[\s\S]*allow read, write: if false;/ },
  { name: 'Storage user banner upload rule', pattern: /match \/users\/\{userId\}\/banner\/\{fileName\}/ },
];

let passed = 0;
for (const check of firestoreAssertions) {
  assert.match(rulesSource, check.pattern, `Missing Firestore security invariant: ${check.name}`);
  passed += 1;
}
for (const check of storageAssertions) {
  assert.match(storageSource, check.pattern, `Missing Storage security invariant: ${check.name}`);
  passed += 1;
}

const total = firestoreAssertions.length + storageAssertions.length;
console.log(`[firestore.rules.test.ts] Verified ${passed}/${total} static rule invariants (Firestore + Storage).`);
if (!process.env.FIRESTORE_EMULATOR_HOST) {
  console.log('[firestore.rules.test.ts] Note: FIRESTORE_EMULATOR_HOST not set; live emulator behavioral tests were NOT executed.');
}
