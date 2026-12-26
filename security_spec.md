# Firestore Security Specification — RacerJay's Gaming Hub

## 1. Data Invariants
1. **Single-Owner Private Save (`/hubSaves/{userId}`)**: Each document belongs strictly to the authenticated user whose `request.auth.uid == userId` and `data.ownerId == request.auth.uid`. Listing `/hubSaves` is unconditionally denied (`allow list: if false`).
2. **Public Zero-PII Per-Game Leaderboards (`/leaderboards/{gameId}/entries/{userId}`)**:
   - `gameId` MUST belong to the exact 17-game catalog allowlist.
   - Zero PII is permitted (strict `hasOnly` allowlist — no `email`, `phone`, `photoURL`, or arbitrary fields).
   - At most one document per user per game (`userId == request.auth.uid` and `data.userId == userId` and `data.gameId == gameId`).
   - Every entry MUST have `score > 0 || playSeconds > 0` so empty spam records cannot be inserted or queried.
   - `allow list` explicitly evaluates `resource.data` (`resource.data.score > 0 || resource.data.playSeconds > 0`) rather than delegating security to the client.
   - Updates are strictly monotonic for competitive integrity (`incoming().score >= existing().score && incoming().playSeconds >= existing().playSeconds`) and only allowlisted fields may change; `userId`, `gameId`, and `createdAt` are immutable.
3. **Public Zero-PII Overall Hall of Fame (`/leaderboardProfiles/{userId}`)**:
   - One document per user (`userId == request.auth.uid` and `data.userId == userId`).
   - Requires `xp > 0` (enforced on write AND in `allow list: if resource.data.xp > 0;`).
   - Monotonic progression on update (`incoming().xp >= existing().xp && incoming().totalPlaySeconds >= existing().totalPlaySeconds && incoming().bestScore >= existing().bestScore`).
   - `userId` and `createdAt` are strictly immutable.
4. **Verified Email for All Writes**: All `create`, `update`, and `delete` operations across `/hubSaves`, `/leaderboards/{gameId}/entries`, and `/leaderboardProfiles` require `request.auth.token.email_verified == true`.
5. **Server Timestamps Only**: `createdAt == request.time` on `create`; `updatedAt == request.time` on both `create` and `update`.
6. **Strict Schema & Bounds (Denial-of-Wallet Protection)**: No unknown/shadow keys (`hasOnly`), all strings/arrays/maps strictly bounded, and path IDs validated via `^[a-zA-Z0-9_\-]+$` (max 128 chars).

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Private Save Access**: `request.auth == null` reading or writing `/hubSaves/user_a`, or writing `/leaderboards/nitro-2048/entries/user_a`.
2. **Cross-User Private Save Read & Cross-User Leaderboard Overwrite**: Signed-in `user_b` calling `get` on `/hubSaves/user_a` or `update`/`delete` on `/leaderboards/nitro-2048/entries/user_a`.
3. **Private Collection Enumeration**: Signed-in `user_a` running `list` on `/hubSaves`.
4. **Unverified Email Write**: Signed-in `user_a` with `email_verified: false` creating `/leaderboards/nitro-2048/entries/user_a` or `/leaderboardProfiles/user_a`.
5. **Identity Spoofing on Create**: Signed-in verified `user_a` creating `/leaderboards/nitro-2048/entries/user_a` with `{ "userId": "user_b", ... }`.
6. **Shadow / Ghost Field Injection (PII / Privilege Escalation)**: Writing `{ ..., "email": "leak@example.com" }` or `{ ..., "isAdmin": true }` to `/leaderboards/nitro-2048/entries/user_a` or `/leaderboardProfiles/user_a`.
7. **Immutable Field Tampering**: Updating `userId`, `gameId`, or `createdAt` on an existing leaderboard entry or profile.
8. **Client-Forged Timestamp**: Sending a backdated or future client `updatedAt` / `createdAt` timestamp instead of `serverTimestamp()` (`request.time`).
9. **Invalid Game ID / Path ID Poisoning**: Writing to `/leaderboards/fake-game-999/entries/user_a` or a path ID exceeding 128 chars or containing invalid characters (`../`).
10. **Oversized String / Resource Poisoning**: Sending `username` > 24 chars, `levelBadge` > 24 chars, or `notesText` > 4000 chars.
11. **Zero-Value Spam / Unbounded Query Bypass**: Creating a leaderboard entry with `score: 0, playSeconds: 0`, or a Hall of Fame profile with `xp: 0`, or running an unbounded `list` query on `/leaderboardProfiles` without `where('xp', '>', 0)`.
12. **Score / XP Downgrade or Value Poisoning on Allowed Key**: Sending negative `score: -50`, string `score: "999999"`, `score > 100000000`, `playerLevel: 0`, or reducing an existing leaderboard `score` below `existing().score` on update.
