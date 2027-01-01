# BidCamp Persistent Profiles & Global Leaderboards — Security Spec

## 1. Data Invariants
1. **PII Isolation**: Emails never exist inside `/profiles/{userId}` or `/profiles/{userId}/results/{resultId}`. They live exclusively in `/users_private/{userId}`, readable and writable only by the verified owner.
2. **Identity Integrity**: Every document's `uid` field must strictly match `request.auth.uid` and the `{userId}` path wildcard on create and remain immutable forever.
3. **Leaderboard Integrity**:
   - Creating a `/profiles/{userId}` document initializes all career counters (`auctionsPlayed`, `trophies`, `podiums`, `multiplayerWins`, `multiplayerPlayed`, `bestXiScore`, `bestStealValueIndex`) to `0` so new users cannot mint fake trophies.
   - Incrementing career stats requires an atomic Firestore batch that simultaneously creates a new immutable `/profiles/{userId}/results/{resultId}` receipt (verified via `existsAfter`), and can only increase `auctionsPlayed` by exactly `+1`, `trophies` by `+0` or `+1`, `podiums` by `+0` or `+1`, and never decrease `bestXiScore` or `bestStealValueIndex`.
4. **Terminal Immutability**: `/profiles/{userId}/results/{resultId}` receipts cannot be updated or deleted once recorded, and `resultId` must match `roomId` (preventing duplicate submissions of the same room).
5. **Temporal Integrity**: `createdAt` and `updatedAt` must strictly equal `request.time`.
6. **Public Query Discipline**: `allow list` on `/profiles` explicitly enforces `resource.data.isPublic == true && resource.data.auctionsPlayed >= 0`, so private profiles (`isPublic == false`) can never be scraped from leaderboard queries.
7. **Master Gate**: Accessing `/profiles/{userId}/results/{resultId}` verifies parent `/profiles/{userId}` exists.

## 2. The "Dirty Dozen" Payloads (All MUST return PERMISSION_DENIED)
1. **Identity Spoofing on Create**: Writing `/profiles/alice` while authenticated as `bob` (`uid: "alice"`).
2. **Self-Minted Trophies on Create**: Creating `/profiles/alice` with `trophies: 50, auctionsPlayed: 50`.
3. **Shadow / Ghost Field Injection**: Creating or updating `/profiles/alice` with extra field `isAdmin: true`.
4. **PII Leak Read**: Reading `/users_private/alice` as `bob`.
5. **Private Profile Scraping**: Querying `/profiles` without `isPublic == true` filter (returns private docs with `isPublic: false`).
6. **Unverified Email Write**: Creating/updating `/profiles/alice` when `request.auth.token.email_verified == false`.
7. **Trophy Jump Without Receipt**: Updating `/profiles/alice` to set `trophies: 10, auctionsPlayed: 10` without an atomic `+1` receipt write.
8. **Invalid Path Variable / ID Poisoning**: Creating `/profiles/bad..id$` or a 200-char `resultId`.
9. **Client Timestamp Forgery**: Creating `/profiles/alice/results/ROOM1` with `createdAt: "2020-01-01T00:00:00Z"`.
10. **Mutating Immutable Receipt**: Updating `score` or `won` on an existing `/profiles/alice/results/ROOM1`.
11. **Value Poisoning on Update**: Updating `displayName` to a 500-char string or non-string (`12345`).
12. **Decreasing Career High / Wrong Result ID**: Submitting `/profiles/alice/results/OTHER` where `data.roomId: "ROOM1"`, or trying to lower `bestXiScore`.
