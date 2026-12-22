# Firestore Security Specification — RacerJay's Gaming Hub

## 1. Data Invariants
1. **Single-Owner Private Save**: Each document at `/hubSaves/{userId}` belongs strictly to the authenticated user whose `request.auth.uid == userId` and `data.ownerId == request.auth.uid`.
2. **Zero PII Exposure**: `/hubSaves/{userId}` never stores email addresses, phone numbers, or addresses. Listing `/hubSaves` is unconditionally denied (`allow list: if false`).
3. **Verified Email for Writes**: All `create`, `update`, and `delete` operations require `request.auth.token.email_verified == true`.
4. **Immutable Ownership & Creation Time**: `ownerId` and `createdAt` are immutable after document creation.
5. **Server Timestamps Only**: `createdAt == request.time` on `create`; `updatedAt == request.time` on both `create` and `update`.
6. **Strict Schema & Bounds (Denial-of-Wallet Protection)**: No unknown/shadow keys (`hasOnly`), all strings, arrays, and maps strictly bounded in size, and `userId` validated via `^[a-zA-Z0-9_\-]+$` with max length 128.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: `request.auth == null` reading or writing `/hubSaves/user_a`.
2. **Cross-User Read**: Signed-in `user_b` calling `get` on `/hubSaves/user_a`.
3. **Collection Enumeration (List)**: Signed-in `user_a` running `list` on `/hubSaves`.
4. **Unverified Email Write**: Signed-in `user_a` with `email_verified: false` creating `/hubSaves/user_a`.
5. **Identity Spoofing on Create**: Signed-in verified `user_a` creating `/hubSaves/user_a` with `{ "ownerId": "user_b", ... }`.
6. **Shadow / Ghost Field Injection**: Signed-in verified `user_a` writing `{ ..., "isAdmin": true }` or `{ ..., "role": "superadmin" }`.
7. **Immutable Field Tampering (`ownerId` / `createdAt`)**: Signed-in verified `user_a` updating `createdAt` or `ownerId` on an existing save.
8. **Client-Forged Timestamp**: Signed-in verified `user_a` sending a backdated `updatedAt` instead of `serverTimestamp()` (`request.time`).
9. **ID Poisoning**: Creating or reading `/hubSaves/invalid..path..150chars...` exceeding 128 chars or containing disallowed characters.
10. **Oversized String / Resource Poisoning**: Sending `notesText` with > 4000 characters or `username` with > 32 characters.
11. **Unbounded Array / Invalid Element Type**: Sending `favorites` with 25 elements or `[12345]` instead of strings.
12. **Value Poisoning on Allowed Key**: Updating `theme` to `"hacked"` (outside enum), `xp` to `-500` or `"999999"`, or `saved2048.cells` to length 3 instead of 16.
