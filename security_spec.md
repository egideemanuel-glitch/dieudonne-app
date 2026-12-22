# Relay Security Specification

## 1. Data Invariants
1. **PII Isolation**: User email addresses and private counters live strictly inside `/users/{userId}/private/info`, accessible only when `request.auth.uid == userId`. Public profiles at `/users/{userId}` never store email, phone, or private credentials.
2. **Verified Write Gate**: Every write operation requires `request.auth != null && request.auth.token.email_verified == true`.
3. **Immutable Ownership**: `uid`, `authorId`, `senderId`, `createdBy`, `fromUid`, and `createdAt` can never be mutated after creation.
4. **Master Gate for Chat**: Reading or posting messages inside `/conversations/{conversationId}/messages/{messageId}` requires an authoritative membership document at `/conversations/{conversationId}/members/$(request.auth.uid)`.
5. **Atomic Counters**: Likes on videos, shorts, and posts must be updated atomically by `±1` alongside creation/deletion of `/likes/{request.auth.uid}` via `existsAfter()`.
6. **Strict List Scoping**: No blanket `allow list: if isSignedIn();` rules. Every `list` rule validates `resource.data` (e.g., `visibility == 'public'`, `authorId == request.auth.uid`, `request.auth.uid in resource.data.memberIds`, or parent membership).
7. **Server Timestamps**: All `createdAt` and `updatedAt` mutations must equal `request.time`.

## 2. Dirty Dozen Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Spoofed Video Author**: Create `/videos/v1` with `authorId: "victim_uid"` while authenticated as `"attacker_uid"`.
2. **PII Snooping**: `get /users/victim_uid/private/info` as `"attacker_uid"`.
3. **Shadow Field Injection**: Create `/posts/p1` including unexpected key `isVerified: true`.
4. **ID Poisoning**: Create `/videos/<1500-char string>` or invalid characters (`$bad!id`).
5. **Fake Like Inflation**: Update `/videos/v1` with `likesCount: 99999` without creating a corresponding like doc.
6. **Unverified Email Write**: Create `/posts/p1` with `request.auth.token.email_verified == false`.
7. **Chat Eavesdropping**: `list /conversations/c1/messages` when caller is not in `/conversations/c1/members/{uid}`.
8. **Fake Message Sender**: Create `/conversations/c1/messages/m1` with `senderId: "other_member_uid"`.
9. **Client Timestamp Forgery**: Create `/posts/p1` with `createdAt` set to a past date instead of `request.time`.
10. **Immutable Field Swap**: Update `/users/u1` changing `uid` or `createdAt`.
11. **Oversized Payload (Denial of Wallet)**: Create `/posts/p1` with a `50000`-character `text` string.
12. **Terminal Friend Request Mutation**: Update `/friendRequests/r1` after `status` has already become `"declined"` or `"accepted"` (must create a fresh request or remain locked).
