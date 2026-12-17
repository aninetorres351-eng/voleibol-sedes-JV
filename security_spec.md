# Security Specification — Club de Voleibol de Alto Rendimiento

## 1. Data Invariants
1. **Primary Administrator Protection**: Only the verified Google Primary Administrator (`request.auth.token.email_verified == true && request.auth.token.email.lower() == 'ltorresvargas41@gmail.com'`) is the immutable root workspace owner (`/users/{userId}` where `request.auth.uid == userId`). No user (including secondary Administrators) may delete `/users/{userId}` or create/modify/delete a staff record targeting `ltorresvargas41@gmail.com`.
2. **Multi-Admin & Staff Membership Binding (`/staffMembers/{authUid}` and `/staffEmails/{emailKey}`)**:
   - Branch staff and secondary Administrators created with credentials authenticate via `/staffMembers/{request.auth.uid}`.
   - Secondary Administrators signing in with Google authenticate via either `/staffMembers/{request.auth.uid}` or `/staffEmails/{request.auth.token.email.lower()}` (strictly requiring `request.auth.token.email_verified == true`).
   - Users may only `get` their own membership record (no `allow list` on `/staffMembers` or `/staffEmails`). Only active workspace Administrators may create, update, or delete non-primary staff records.
3. **Strict Branch & Role Enforcement**:
   - Only `isWorkspaceOwner(userId)` or an active `ADMINISTRADOR` (`isSecondaryAdmin(userId)`) may read/query across all 3 branches, view consolidated balances, manage `/staffUsers`, `/staffMembers`, `/staffEmails`, update workspace preferences, edit/delete movements, or delete students/expenses/evidences.
   - Active `EDITOR` and `SOLO_VISTA` users remain strictly locked to their server-stored `assignedBranch in ['SAN_MIGUEL', 'REBAZA_ACOSTA', 'HUAYCAN']` on every `get`, `list`, `create`, and `update`.
4. **Temporal & Structural Integrity**: `createdAt` and `updatedAt` must equal `request.time` on create; `ownerId`, `createdAt`, `modality`, `year`, `monthIndex`, `scopeKey`, and existing `branch` are immutable on update.
5. **Safe Evidence Attachments**: Evidence documents under `/evidences/{evidenceId}` are immutable, allow only `image/jpeg`, `image/png`, `image/webp`, `image/gif`, `application/pdf`, reject SVG/HTML/JS `data:` payloads, and enforce `dataUrl.size() <= 920000`.
6. **Global Club Branding (`/configuracion/general`)**: Stores only the non-PII compressed club crest (`logoDataUrl` as `null` or validated `data:image/(jpeg|jpg|png|webp|gif);base64,...` `<= 700000` bytes) and `updatedAt`. Public `get` on `general` enables instant loading across all devices and login screens (`allow list: if false`); only active workspace Administrators may create or update it.

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Unauthenticated read/write**: `{ auth: null }` -> `PERMISSION_DENIED`
2. **Unauthorized Google user**: `{ auth: { uid: 'other', token: { email: 'intruder@gmail.com', email_verified: true } } }` not in `/staffEmails` -> `PERMISSION_DENIED`
3. **Email spoofing without verification**: `{ auth: { uid: 'other', token: { email: 'admin2@gmail.com', email_verified: false } } }` -> `PERMISSION_DENIED`
4. **Staff self-escalation on `/staffMembers` or `/staffEmails`**: `EDITOR` updating their own `role: 'ADMINISTRADOR'` -> `PERMISSION_DENIED`
5. **Targeting Primary Administrator**: secondary `ADMINISTRADOR` creating/updating/deleting a staff/email record for `ltorresvargas41@gmail.com` or deleting `/users/{ownerId}` -> `PERMISSION_DENIED`
6. **Cross-branch list query by `EDITOR`/`SOLO_VISTA` staff**: `SAN_MIGUEL` staff querying `/users/ownerUid/students` without `where('branch', '==', 'SAN_MIGUEL')` or querying `'HUAYCAN'` -> `PERMISSION_DENIED`
7. **Cross-branch write by `EDITOR`**: `SAN_MIGUEL` Editor creating/updating a student or movement with `branch: 'REBAZA_ACOSTA'` -> `PERMISSION_DENIED`
8. **Write by `SOLO_VISTA` staff**: `SOLO_VISTA` staff attempting to create/update student, payment, expense, or evidence -> `PERMISSION_DENIED`
9. **Suspended admin/staff access**: secondary `ADMINISTRADOR` or staff with `active: false` attempting any read or write -> `PERMISSION_DENIED`
10. **Non-admin reading staff PII list**: `EDITOR`/`SOLO_VISTA` listing `/users/ownerUid/staffUsers` -> `PERMISSION_DENIED`
11. **Shadow field / immutable branch mutation**: updating `branch` or injecting `isAdmin: true` on student/movement -> `PERMISSION_DENIED`
12. **XSS SVG/HTML evidence upload**: creating `/evidences/ev1` with `mimeType: 'image/svg+xml'` or `dataUrl: 'data:text/html;base64,...'` -> `PERMISSION_DENIED`
