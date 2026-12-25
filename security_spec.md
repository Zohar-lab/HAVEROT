# Security Specification — קשר חיפה (EDU Haifa LAN Messaging)

## 1. Data Invariants
1. **Organizational Domain Gate**: Only authenticated users with `email_verified == true` and an email matching `^[^@\s]+@edu-haifa\.org(\.il)?$` (case-insensitive) may read or write any application collection.
2. **PII Isolation**: Raw email addresses are stored ONLY inside `/users/{userId}/private/info`, readable strictly by `userId == request.auth.uid` or `isAdmin()`. `/users/{userId}` and `/emailDirectory/{emailHash}` store zero raw email strings.
3. **No Directory Enumeration**: `/emailDirectory` and `/stationCodes` forbid `list` entirely (`allow list: if false`). Peers can only perform exact-key `get` lookups by SHA-256 email hash or 6-char pairing code.
4. **Master Gate Room Isolation**: Every read/write on `/rooms/{roomId}/messages` and `/rooms/{roomId}/signals` verifies membership in `/rooms/{roomId}/members/{request.auth.uid}` via `exists()`.
5. **Bounded Participant Array**: `/rooms/{roomId}.participantIds` is strictly bounded to 1–2 valid UID strings with no duplicates.
6. **Immutable Ownership & Timestamps**: `uid`, `senderId`, `createdBy`, `roomId`, `createdAt` cannot be modified after creation. All timestamps must equal `request.time`.
7. **Terminal State Locking**: Once a room reaches `status == 'archived'`, no non-admin updates are permitted.
8. **Shadow-Field Rejection**: Every `create` verifies `keys().hasAll(...) && keys().hasOnly(...)`. Every `update` wraps `isValid[Entity](incoming())` and uses named action branches with `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. Unauthenticated read of `/rooms/dm_a_b/messages/m1`.
2. Non-org Gmail (`student@gmail.com`) attempting to create `/users/{uid}`.
3. Unverified org email (`email_verified: false`) attempting to write `/users/{uid}/private/info`.
4. Non-owner reading another student's `/users/{otherUid}/private/info`.
5. Enumeration query `list` on `/emailDirectory` or `/stationCodes`.
6. Shadow field injection: creating `/rooms/{roomId}/messages/m1` with extra key `isAdmin: true`.
7. Identity spoofing: creating a message with `senderId` set to another student's UID.
8. Timestamp forgery: creating a message with client-provided `createdAt` instead of `request.time`.
9. Oversized payload: message `text` length > 2000 characters or invalid document ID containing spaces/symbols.
10. Value poisoning on room update: updating `lastMessageText` to a boolean or 1MB string.
11. Unauthorized room join: joining a `direct` room or an already-full `lan_pair` room (`participantIds.size() == 2`).
12. Terminal state bypass: non-admin updating a room whose `status` is `'archived'`.
