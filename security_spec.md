# YOMI Security Specification (Payload-First Security TDD)

## Data Invariants
1. **Default Deny**: All unmatched paths in Firestore and Storage are denied.
2. **Verified Email Gate**: Every authenticated write requires `request.auth != null && request.auth.token.email_verified == true`.
3. **Exclusive Owner via Custom Claim**: Only `jonjoaoneves@gmail.com` with `email_verified == true` **and** Firebase Auth Custom Claim `owner == true` (assigned exclusively via trusted Firebase Admin SDK) holds root `OWNER` privileges. No frontend email comparison or user-editable document grants `OWNER`.
4. **PII Isolation**: `users/{userId}` stores `email`, `phone`, and `full_name` and is readable only by the document owner (`request.auth.uid == userId`) or `ADMIN`/`OWNER`.
5. **Immutable Public Handle & Email**: `usernames/{username}` cannot be reassigned once claimed; `users/{userId}.username` and `users/{userId}.email` are immutable after creation.
6. **Zero Client Self-Escalation**: Users creating or editing `users/{userId}` cannot set or alter `role` (beyond `'READER'`) or `status` (beyond `'ACTIVE'`). Staff roles originate exclusively in `staffRoles/{uid}` written by `OWNER` or accepted from a non-expired, non-revoked `staffInvites/{email}`.
7. **Draft Content Protection**: Unpublished `series`, `chapters`, `chapterPages`, and Storage chapter page images are inaccessible to non-staff users. Chapters cannot be published with `pages_count == 0`.
8. **Moderation Integrity**: Comment authors cannot restore comments already marked `HIDDEN` or `DELETED` by moderation. Report updates bind `resolved_by == request.auth.uid`.
9. **Critical Settings Protection**: Only `OWNER` can modify `maintenance_mode` or `allow_new_registrations` in `appSettings/platform`.
10. **Append-Only Audit Trail**: `auditLogs` can only be created by verified staff (`actor_uid == request.auth.uid`) with strict schema validation and cannot be updated or deleted.

## Adversarial Payloads Checked
1. **Unverified / Unclaimed Owner Spoof**: Token has `email: "jonjoaoneves@gmail.com"` without `owner: true` or with `email_verified: false` -> `PERMISSION_DENIED`.
2. **Self-Privilege Escalation on Signup**: `users/{uid}` create payload with `role: "OWNER"` or `role: "ADMIN"` -> `PERMISSION_DENIED`.
3. **Ghost Field Shadow Injection**: `users/{uid}` or `appSettings/platform` update adding arbitrary field -> `PERMISSION_DENIED`.
4. **Cross-User PII Read**: Non-admin authenticated user attempting `get(/users/otherUid)`, `list(/users)`, or `get(/ratings/otherRating)` -> `PERMISSION_DENIED`.
5. **Immutable Username/Email Hijack**: `users/{uid}` update modifying `username` or `email` -> `PERMISSION_DENIED`.
6. **Private PageNote Exfiltration**: Non-owner attempting `get(/pageNotes/{noteId})` or `list(/pageNotes)` with wrong `user_id` -> `PERMISSION_DENIED`.
7. **Unpublished Chapter/Page Leak**: Reader attempting to read draft chapter metadata, `chapterPages`, or Storage page object -> `PERMISSION_DENIED`.
8. **Comment Unhide Bypass**: Author updating a `HIDDEN` comment back to `VISIBLE` -> `PERMISSION_DENIED`.
9. **Staff Role Tampering by Admin**: `ADMIN` attempting to write `/staffRoles/{uid}` or `/staffInvites/{email}` -> `PERMISSION_DENIED`.
10. **Owner Account Lockout**: Anyone attempting to update `/users/{ownerUid}` with `status: "BANNED"` or `role: "READER"` -> `PERMISSION_DENIED`.
11. **Non-Atomic Vote Inflation**: Incrementing `suggestions/{id}.votes_count` without creating matching `suggestionVotes/{id}_{uid}` -> `PERMISSION_DENIED`.
12. **Critical Setting Tampering by Admin**: `ADMIN` modifying `maintenance_mode` or `allow_new_registrations` -> `PERMISSION_DENIED`.
13. **Audit Log Erasure**: Staff attempting `delete(/auditLogs/{logId})` or `update(/auditLogs/{logId})` -> `PERMISSION_DENIED`.
14. **Empty Published Chapter**: Staff creating `chapter` with `published: true` and `pages_count: 0` or `chapterPages` with empty `pages` array -> `PERMISSION_DENIED`.
