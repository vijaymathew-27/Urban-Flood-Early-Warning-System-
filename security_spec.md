# Firestore Security Rules Specification

## Data Invariants
1. Every document under `/users/{userId}` belongs strictly to the authenticated, email-verified user whose `request.auth.uid == userId`.
2. PII (`email`, `providerId`) resides solely in `/users/{userId}/private/profile`, readable and writable only by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
3. Client-created `/users/{userId}` profiles MUST specify `role == 'user'`, and `role` is strictly immutable on client updates (preventing privilege escalation to `admin`). Server-side RBAC governs administrative operations.
4. No unauthenticated or unverified user can read, list, create, update, or delete any user document or saved location.
5. No user can list `/users` or enumerate another user's private documents or saved locations.
6. All document IDs (`userId`, `docId`, `locationId`) match `^[a-zA-Z0-9_-]+$` and `size() <= 128`.
7. Immutable ownership/creation fields (`uid`, `ownerUid`, `role`, `createdAt`) cannot be reassigned after creation; `createdAt` and `updatedAt` must equal `request.time`.

## Dirty Dozen Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. Unauthenticated read of `/users/uid_1/private/profile`
2. Unverified-email user write to `/users/uid_1` (`email_verified == false`)
3. Cross-user read of `/users/uid_2/private/profile` by `uid_1`
4. Collection-wide `list` query on `/users`
5. Privilege escalation on `/users/uid_1` create or update (`{ role: "admin" }` or `{ isAdmin: true }`)
6. Identity spoofing on `/users/uid_1` (`{ uid: "uid_2", ... }`)
7. Client-forged `createdAt` timestamp instead of `request.time`
8. Mutating `createdAt`, `role`, or `uid` on `/users/uid_1` update
9. Invalid coordinate range on `/users/uid_1/savedLocations/loc_1` (`latitude: 999`)
10. Oversized `displayName` (> 120 chars) resource exhaustion payload
11. Malicious path ID (`locationId` > 128 chars or containing invalid chars)
12. Cross-user `list` query on `/users/uid_2/savedLocations` by `uid_1`
