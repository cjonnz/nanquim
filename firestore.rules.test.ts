/**
 * Security Specification Verification Suite for NANQUIM firestore.rules and storage.rules.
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
  { name: 'Profile creation does not depend on existing active profile', pattern: /function canCreateOwnProfile\(userId\)[\s\S]*isVerifiedUser\(\)[\s\S]*request\.auth\.uid == userId/ },
  { name: 'Immutable username and email on users update', pattern: /incoming\(\)\.username == existing\(\)\.username[\s\S]*incoming\(\)\.email == existing\(\)\.email/ },
  { name: 'Owner record protection helper', pattern: /function isNotOwnerRecord\(data\)[\s\S]*jonjoaoneves@gmail\.com/ },
  { name: 'Staff roles exclusive OWNER delete', pattern: /match \/staffRoles\/\{uid\}[\s\S]*allow delete: if isValidId\(uid\) && isRootOwner\(\)/ },
  { name: 'Staff invites expiration and revocation checks', pattern: /expires_at_ms[\s\S]*revoked/ },
  { name: 'Private pageNotes owner-only rule', pattern: /match \/pageNotes\/\{noteId\}[\s\S]*resource\.data\.user_id == request\.auth\.uid/ },
  { name: 'Published check on series list', pattern: /match \/series\/\{seriesId\}[\s\S]*allow list: if resource\.data\.published == true \|\| canManageCatalog\(\);/ },
  { name: 'Published chapter requires pages_count > 0', pattern: /\(!data\.published \|\| data\.pages_count > 0\)/ },
  { name: 'Published chapterPages requires non-empty pages', pattern: /\(!incoming\(\)\.published \|\| incoming\(\)\.pages\.size\(\) > 0\)/ },
  { name: 'Comment author cannot unhide moderated comment and must scrub DELETED content', pattern: /existing\(\)\.status == 'VISIBLE'[\s\S]*incoming\(\)\.status == 'VISIBLE'[\s\S]*incoming\(\)\.status == 'DELETED'[\s\S]*incoming\(\)\.content == '\[Comentário removido\]'/ },
  { name: 'Atomic comment like check via existsAfter', pattern: /existsAfter\(\/databases\/\$\(database\)\/documents\/commentLikes\// },
  { name: 'Strict 1-level reply depth check in comments create', pattern: /parent_comment_id[\s\S]*get\(\/databases\/\$\(database\)\/documents\/comments\// },
  { name: 'Reply must match parent series_id and chapter_id', pattern: /data\.series_id == incoming\(\)\.series_id[\s\S]*data\.get\('chapter_id', null\) == incoming\(\)\.get\('chapter_id', null\)/ },
  { name: 'Report update binds resolved_by to caller', pattern: /incoming\(\)\.resolved_by == request\.auth\.uid/ },
  { name: 'Atomic suggestion vote check via existsAfter', pattern: /existsAfter\(\/databases\/\$\(database\)\/documents\/suggestionVotes\// },
  { name: 'Ratings get restricted to owner or admin', pattern: /match \/ratings\/\{ratingId\}[\s\S]*resource\.data\.user_id == request\.auth\.uid \|\| isAdmin\(\)/ },
  { name: 'Uploads strict schema blueprint validation', pattern: /function isValidUploadJob\(data\)/ },
  { name: 'Audit logs strict schema + immutable append-only', pattern: /match \/auditLogs\/\{logId\}[\s\S]*isValidAuditLog\(incoming\(\)\)[\s\S]*allow update, delete: if false;/ },
  { name: 'Critical appSettings locked to OWNER', pattern: /match \/appSettings\/\{settingId\}[\s\S]*incoming\(\)\.maintenance_mode == existing\(\)\.maintenance_mode[\s\S]*incoming\(\)\.allow_new_registrations == existing\(\)\.allow_new_registrations/ },
  { name: 'Path ID validation helper', pattern: /function isValidId\(id\)/ },
  { name: 'Optional banner_url allowed in user profile schema and update', pattern: /'banner_url'/ },
  { name: 'Upload job limit aligned to 180 MB for ZIP/CBZ pipeline', pattern: /file_size_bytes <= 188743680/ },
  { name: 'Chapter access_tier validated (FREE | SUBSCRIBER)', pattern: /data\.access_tier in \['FREE', 'SUBSCRIBER'\]/ },
  { name: 'Server entitlement helper checks active status and expiration', pattern: /function hasActiveEntitlement\(\)[\s\S]*userEntitlements[\s\S]*valid_until_ms > request\.time\.toMillis\(\)/ },
  { name: 'Chapter access defaults to FREE and gates SUBSCRIBER by entitlement', pattern: /function isChapterAccessAllowed\(chapterData\)[\s\S]*access_tier == 'FREE'[\s\S]*hasActiveEntitlement\(\)/ },
  { name: 'Normalized chapters/{chapterId}/pages subcollection protected by parent gate', pattern: /match \/pages\/\{pageId\}[\s\S]*canReadChapterByParent\(chapterId\)/ },
  { name: 'Legacy chapterPages checks both own and parent access_tier', pattern: /match \/chapterPages\/\{chapterId\}[\s\S]*isChapterAccessAllowed\(resource\.data\)[\s\S]*canReadChapterByParent\(chapterId\)/ },
  { name: 'Subscription plans writable exclusively by OWNER', pattern: /match \/subscriptionPlans\/\{planId\}[\s\S]*isRootOwner\(\)[\s\S]*isValidSubscriptionPlan\(incoming\(\)\)/ },
  { name: 'Subscriptions collection denies all client writes', pattern: /match \/subscriptions\/\{subscriptionId\}[\s\S]*allow create, update, delete: if false;/ },
  { name: 'User entitlements collection denies all client writes', pattern: /match \/userEntitlements\/\{uid\}[\s\S]*allow create, update, delete: if false;/ },
  { name: 'Payment events log restricted to admin read and denies all client writes', pattern: /match \/paymentEvents\/\{eventId\}[\s\S]*allow get, list: if isAdmin\(\);[\s\S]*allow create, update, delete: if false;/ },
  { name: 'Private readingProgress update enforces existing owner and immutable user_id', pattern: /match \/readingProgress\/\{progressId\}[\s\S]*allow update:[\s\S]*existing\(\)\.user_id == request\.auth\.uid[\s\S]*incoming\(\)\.user_id == existing\(\)\.user_id/ },
  { name: 'Private bookmarks update enforces existing owner and immutable user_id', pattern: /match \/bookmarks\/\{bookmarkId\}[\s\S]*allow update:[\s\S]*existing\(\)\.user_id == request\.auth\.uid[\s\S]*incoming\(\)\.user_id == existing\(\)\.user_id/ },
  { name: 'Private pageNotes update enforces existing owner and immutable user_id', pattern: /match \/pageNotes\/\{noteId\}[\s\S]*allow update:[\s\S]*existing\(\)\.user_id == request\.auth\.uid[\s\S]*incoming\(\)\.user_id == existing\(\)\.user_id/ },
  { name: 'Collections update enforces existing owner and immutable user_id', pattern: /match \/collections\/\{collectionId\}[\s\S]*allow update:[\s\S]*existing\(\)\.user_id == request\.auth\.uid[\s\S]*incoming\(\)\.user_id == existing\(\)\.user_id/ },
  { name: 'Comment create binds incoming().id to document path ID', pattern: /match \/comments\/\{commentId\}[\s\S]*allow create:[\s\S]*incoming\(\)\.id == commentId/ },
  { name: 'CommentLikes create verifies target comment exists and is VISIBLE', pattern: /match \/commentLikes\/\{likeId\}[\s\S]*exists\(\/databases\/\$\(database\)\/documents\/comments\/\$\(incoming\(\)\.comment_id\)\)[\s\S]*data\.status == 'VISIBLE'/ },
  { name: 'SuggestionVotes create verifies target suggestion exists', pattern: /match \/suggestionVotes\/\{voteId\}[\s\S]*exists\(\/databases\/\$\(database\)\/documents\/suggestions\/\$\(incoming\(\)\.suggestion_id\)\)/ },
  { name: 'ReadingProgress validates scroll_position bounds and reading_mode enum', pattern: /scroll_position <= 1[\s\S]*reading_mode in \['LTR', 'RTL', 'DOUBLE_PAGE', 'WEBTOON'\]/ },
  { name: 'Legacy user docs without id remain updatable while create requires id == uid', pattern: /\(!\('id' in data\) \|\| \(data\.id is string && data\.id == data\.uid\)\)[\s\S]*allow create:[\s\S]*\('id' in incoming\(\)\)[\s\S]*incoming\(\)\.id == incoming\(\)\.uid/ },
  { name: 'Top-level DELETED comment tombstones stay listable without exposing replies or HIDDEN', pattern: /allow list: if resource\.data\.status == 'VISIBLE'[\s\S]*resource\.data\.status == 'DELETED' && resource\.data\.parent_comment_id == null/ },
  { name: 'Comment soft-delete enforces placeholder content and spoiler false', pattern: /incoming\(\)\.status == 'DELETED'[\s\S]*incoming\(\)\.content == '\[Comentário removido\]'[\s\S]*incoming\(\)\.is_spoiler == false/ },
  { name: 'Client reply_count writes are completely blocked in comments update rules', pattern: /match \/comments\/\{commentId\}[\s\S]*allow update:(?![\s\S]*affectedKeys\(\)\.hasOnly\([^\]]*'reply_count')/ },
  { name: 'Admin profile cleanup only allows clearing avatar_url, banner_url, and bio to empty string', pattern: /incoming\(\)\.avatar_url == ''[\s\S]*incoming\(\)\.banner_url == ''[\s\S]*incoming\(\)\.bio == ''/ },
];

const storageAssertions: Array<{ name: string; pattern: RegExp }> = [
  { name: 'Storage Custom Claim owner==true check', pattern: /request\.auth\.token\.owner == true[\s\S]*jonjoaoneves@gmail\.com/ },
  { name: 'Storage references (default) Firestore DB ID', pattern: /databases\/\(default\)\/documents\/staffRoles/ },
  { name: 'Storage protects unpublished chapter pages', pattern: /isChapterPublished\(chapterId\)/ },
  { name: 'Storage verifies chapter belongs to seriesId path segment', pattern: /function isChapterInSeries\(seriesId, chapterId\)[\s\S]*data\.series_id == seriesId/ },
  { name: 'Storage enforces chapter access_tier via userEntitlements', pattern: /function isChapterAccessAllowed\(chapterId\)[\s\S]*access_tier == 'FREE'[\s\S]*hasActiveEntitlement\(\)/ },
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
