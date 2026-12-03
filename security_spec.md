# Security Specification & Payload-First TDD — My Quran

## 1. Data Invariants
1. **Owner-Only Private Account (`/users/{userId}`)**: Every account document contains PII (`email`) and private progress. Only the authenticated owner (`request.auth.uid == userId`) with verified email (`email_verified == true` for writes) may read, create, update, or delete their document. Listing `/users` is strictly denied.
2. **Owner-Only Daily Logs (`/users/{userId}/dailyLogs/{dateKey}`)**: A daily log cannot exist without a valid parent `/users/{userId}` document (`Master Gate`). `dateKey` must match `YYYY-MM-DD`, `userId` must match the owner UID, and numeric counters are bounded.
3. **Owner-Only Memorization Projects (`/users/{userId}/projects/{projectId}`)**: Personal memorization projects require a parent `/users/{userId}` document (`Master Gate`). `startPage` and `endPage` are integers within `1..604` with `endPage >= startPage`. Once `status` becomes `'selesai'`, the project reaches a terminal locked state for updates.
4. **PII-Isolated Public Directory (`/publicProfiles/{userId}`)**: Public user cards exclude email or sensitive PII. Only records with `isPublic == true` can be listed or fetched by other signed-in users. Users can only write or delete their own `publicProfiles/{uid}` card.
5. **Temporal Integrity & Immutability**: All `createdAt` and `updatedAt` timestamps must equal `request.time`. Ownership (`uid`, `userId`) and `createdAt` are immutable after creation.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Cross-User Profile Read**: Authenticated User B calls `get(/users/userA)` -> DENIED (`isOwner` fails).
2. **Users Collection Scrape**: Authenticated User B calls `list(/users)` -> DENIED (`allow list: if false`).
3. **UID Spoofing on Create**: User A tries to create `/users/userA` with `{ uid: "userB", ... }` -> DENIED (`uid == request.auth.uid` fails).
4. **Shadow Field Injection**: User A creates `/users/userA` with extra ghost field `{ ..., role: "admin" }` -> DENIED (`keys().hasOnly(...)` fails).
5. **Client Timestamp Forgery**: User A creates `/users/userA` with client-supplied `createdAt: "2020-01-01"` instead of `serverTimestamp()` -> DENIED (`createdAt == request.time` fails).
6. **Unverified Email Write**: Unverified email user tries to create `/users/userA` -> DENIED (`email_verified == true` fails).
7. **ID Poisoning**: User A writes `/users/userA/projects/${'x'.repeat(200)}` -> DENIED (`isValidId` fails).
8. **Orphaned Project Create**: User writes `/users/userA/projects/p1` without an existing `/users/userA` parent doc -> DENIED (Master Gate `exists(...)` fails).
9. **Invalid Page Range**: User creates project with `startPage: 200, endPage: 100` -> DENIED (`endPage >= startPage` fails).
10. **Terminal State Bypass**: User updates a project whose existing `status == 'selesai'` back to `'aktif'` -> DENIED (`existing().status != 'selesai'` fails).
11. **Private Directory Scrape**: User B tries to list `/publicProfiles` without `where('isPublic', '==', true)` or tries to read a doc where `isPublic == false` -> DENIED (`existing().isPublic == true` fails).
12. **Array Overflow**: User updates `/users/userA` with `completedPages` containing `> 604` entries or `badges` containing `> 10` entries -> DENIED (`size()` check fails).
