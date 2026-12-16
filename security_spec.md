# Security Specification — Club de Voleibol de Alto Rendimiento

## 1. Data Invariants
1. **Primary Administrator Isolation**: Only the verified Google Administrator (`request.auth.token.email_verified == true && request.auth.token.email == 'ltorresvargas41@gmail.com'`) owns `/users/{userId}` where `request.auth.uid == userId`, manages `/users/{userId}` preferences, creates/updates/deletes `/users/{userId}/staffUsers/{staffId}` and `/staffMembers/{authUid}`, and performs destructive deletions or cross-branch consolidated reads.
2. **Staff Membership Binding (`/staffMembers/{authUid}`)**: Branch managers authenticate with Firebase Auth Email/Password (`usuario@voleibol.club` or custom email). A user may `get` only their own `/staffMembers/{request.auth.uid}` document (`allow list: if false`); only the Primary Administrator can create, update, or delete `/staffMembers/{authUid}`.
3. **Strict Branch & Role Enforcement**: Only the Primary Administrator (`ltorresvargas41@gmail.com` with verified Google token) can query across all 3 branches or view the consolidated balance. Active `EDITOR` and `SOLO_VISTA` staff users are strictly bound to their server-stored `assignedBranch in ['SAN_MIGUEL', 'REBAZA_ACOSTA', 'HUAYCAN']`. On `/users/{userId}/students`, `/expenses`, `/movements`, and `/evidences`, `list` and `get` enforce `existing().branch == staffBranch()` (rejecting queries for any other branch or unscoped `list`), `create`/`update` require `EDITOR` role matching `assignedBranch`, and `SOLO_VISTA` is read-only. `delete` on students/expenses/movements/evidences and updates on movements/staffUsers remain Administrator-only.
4. **Temporal & Structural Integrity**: `createdAt` and `updatedAt` must equal `request.time` on create; `ownerId`, `createdAt`, `modality`, `year`, `monthIndex`, `scopeKey`, and existing `branch` are immutable on update.
5. **Safe Evidence Attachments**: Evidence documents under `/evidences/{evidenceId}` are immutable, allow only `image/jpeg`, `image/png`, `image/webp`, `image/gif`, `application/pdf`, reject SVG/HTML/JS `data:` payloads, and enforce `dataUrl.size() <= 920000`.

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Unauthenticated read/write**: `{ auth: null }` -> `PERMISSION_DENIED`
2. **Unauthorized Google user**: `{ auth: { uid: 'other', token: { email: 'intruder@gmail.com', email_verified: true } } }` accessing `/users/ownerUid` -> `PERMISSION_DENIED`
3. **Email spoofing without verification**: `{ auth: { uid: 'ownerUid', token: { email: 'ltorresvargas41@gmail.com', email_verified: false } } }` -> `PERMISSION_DENIED`
4. **Staff self-escalation on `/staffMembers`**: staff user updating their own `role: 'ADMINISTRADOR'` or `assignedBranch: 'HUAYCAN'` -> `PERMISSION_DENIED`
5. **Cross-user `/staffMembers` read or list**: staff `u1` reading `/staffMembers/u2` or listing `/staffMembers` -> `PERMISSION_DENIED`
6. **Cross-branch list query by staff**: `SAN_MIGUEL` staff querying `/users/ownerUid/students` without `where('branch', '==', 'SAN_MIGUEL')` or querying `'HUAYCAN'` -> `PERMISSION_DENIED`
7. **Cross-branch write by Editor**: `SAN_MIGUEL` Editor creating/updating a student or movement with `branch: 'REBAZA_ACOSTA'` -> `PERMISSION_DENIED`
8. **Write by `SOLO_VISTA` staff**: `SOLO_VISTA` staff attempting to create/update student, payment, expense, or evidence -> `PERMISSION_DENIED`
9. **Suspended staff access**: staff with `active: false` in `/staffMembers/{uid}` attempting any read or write -> `PERMISSION_DENIED`
10. **Staff reading PII list**: non-admin staff listing `/users/ownerUid/staffUsers` -> `PERMISSION_DENIED`
11. **Shadow field / immutable branch mutation**: updating `branch` or injecting `isAdmin: true` on student/movement -> `PERMISSION_DENIED`
12. **XSS SVG/HTML evidence upload**: creating `/evidences/ev1` with `mimeType: 'image/svg+xml'` or `dataUrl: 'data:text/html;base64,...'` -> `PERMISSION_DENIED`
