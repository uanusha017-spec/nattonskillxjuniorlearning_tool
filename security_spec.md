# Security Specification — NATTON SkillX Junior AI Video Studio

## 1. Data Invariants
1. **Identity Integrity**: Every user-owned document (`characters`, `projects`, `homeworkPacks`, `courses`) MUST have `ownerId == request.auth.uid` on create and `ownerId` immutable on update.
2. **Master Gate Relational Sync**: Every subcollection scene at `/projects/{projectId}/scenes/{sceneId}` MUST verify via `get()` that the parent `/projects/{projectId}` document exists and belongs to `request.auth.uid` (or caller is `isAdmin()`), and `incoming().projectId == projectId`.
3. **PII Isolation**: User email is isolated in `/users/{userId}/private/info` and readable/writable ONLY by the owner or verified admin. `/users/{userId}` forbids self-escalation to `role == 'admin'`.
4. **Immutable Creation Timestamps**: `createdAt` is verified against `request.time` on create and immutable on update; `updatedAt` equals `request.time` on create and update.
5. **Admin-Only Global Config**: `brandSettings`, `providers`, and `admins` are writable ONLY by verified admins (`isAdmin()`).
6. **Verified Email Mandate**: All standard writes require `request.auth != null && request.auth.token.email_verified == true`.
7. **Strict Key Allowlists & Size Bounds**: Every collection checks `data.keys().hasAll(...)` and `data.keys().hasOnly(...)` inside `isValid[Entity]`, plus `.size()` caps on every string and bounded arrays (`lessonTitles.size() <= 20`, `subTopics.size() <= 20`, `items.size() <= 40`).

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read on `/projects/{projectId}`.
2. Unverified email (`email_verified: false`) attempting `create` on `/projects/{projectId}`.
3. Spoofed `ownerId` (`ownerId: "victim-uid"`) when creating `/projects/p1` as `"attacker-uid"`.
4. Shadow field injection (`isVerified: true` or `extraAdminFlag: true`) on `/characters/c1`.
5. Privilege escalation (`role: "admin"`) on `/users/{uid}` create or update by non-admin.
6. Non-owner reading `/users/{victimUid}/private/info` PII document.
7. Oversized ID poisoning (`1500` character string as `projectId`).
8. Oversized string field (`topic` > 300 chars) in `/projects/p1`.
9. Client-forged `createdAt` timestamp (`createdAt != request.time`) on create, or mutating `createdAt` on update.
10. Orphaned scene creation at `/projects/nonexistent/scenes/s1` or `/projects/victims_project/scenes/s1`.
11. Non-admin attempting `write` on `/brandSettings/default` or `/providers/local_ffmpeg`.
12. Blanket `list` query on `/projects` without `where('ownerId', '==', uid)` by a non-admin.
