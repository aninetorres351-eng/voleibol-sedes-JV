# Security Specification — Club de Voleibol de Alto Rendimiento

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`/students/{studentId}`, `/expenses/{expenseId}`, `/movements/{movementId}`, `/staffUsers/{staffId}`, `/evidences/{evidenceId}`) belongs strictly to the authenticated, email-verified user whose `request.auth.uid == userId` and `data.ownerId == request.auth.uid`.
2. Subcollection documents cannot be created or modified unless the parent `/users/{userId}` document exists (`exists(...)`).
3. `modality` must strictly equal `'ACADEMIA'` or `'VACACIONES'`, `branch` / `assignedBranch` must strictly equal `'SAN_MIGUEL'`, `'REBAZA_ACOSTA'`, or `'HUAYCAN'` (with `'ALL'` allowed only on `UserLedgerProfile.selectedBranch` for admin consolidated view), and `scopeKey` must match `^(ACADEMIA|VACACIONES)_[0-9]{4}$` and equal `modality + '_' + string(year)`.
4. `createdAt` and `updatedAt` must strictly equal `request.time` on create; `ownerId`, `createdAt`, `modality`, `year`, `monthIndex`, `scopeKey`, and existing `branch` are immutable on update, and `updatedAt == request.time` on update. Movement records under `/movements/{movementId}` enforce positive `amount > 0`, valid `type in ['INGRESO', 'EGRESO']`, valid `paymentMethod in ['Efectivo', 'Yape', 'Transferencia']`, and allow editing only `amount`, `receiptNumber`, `paymentMethod`, `subject`, and `updatedAt` with all temporal/scope/evidence keys immutable.
5. Staff user records under `/staffUsers/{staffId}` enforce `role in ['ADMINISTRADOR', 'EDITOR', 'SOLO_VISTA']`, `assignedBranch in ['SAN_MIGUEL', 'REBAZA_ACOSTA', 'HUAYCAN']` for non-admin roles, and hashed `pinHash`/`pinSalt` (never plaintext passwords).
6. Payment evidence documents under `/evidences/{evidenceId}` are immutable after creation, enforce `mimeType in ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf']`, reject HTML/SVG/script payloads via strict `dataUrl` regex, and bound `dataUrl.size() <= 920000` to protect Firestore 1MB document limits.

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Unauthenticated read/write**: `{ auth: null }` -> `PERMISSION_DENIED`
2. **Unverified email**: `{ auth: { uid: 'u1', token: { email_verified: false } } }` -> `PERMISSION_DENIED`
3. **Cross-user read/write**: `u2` accessing `/users/u1/students/s1` -> `PERMISSION_DENIED`
4. **Owner spoofing**: `u1` creating `/users/u1/students/s1` with `ownerId: 'u2'` -> `PERMISSION_DENIED`
5. **Ghost/shadow field injection**: creating student or evidence with extra `isAdmin: true` -> `PERMISSION_DENIED`
6. **Oversized path ID poisoning**: `/users/u1/evidences/${'a'.repeat(200)}` -> `PERMISSION_DENIED`
7. **Invalid branch**: creating student or movement with `branch: 'OTRA_SEDE'` or `branch: 'ALL'` -> `PERMISSION_DENIED`
8. **ScopeKey mismatch**: `modality: 'ACADEMIA', year: 2027, scopeKey: 'VACACIONES_2027'` -> `PERMISSION_DENIED`
9. **Client-forged timestamp**: `createdAt: new Date('2020-01-01')` -> `PERMISSION_DENIED`
10. **Immutable branch mutation on update**: changing `branch` on an existing student/expense/movement -> `PERMISSION_DENIED`
11. **XSS SVG/HTML evidence upload**: creating `/evidences/ev1` with `mimeType: 'image/svg+xml'` or `dataUrl: 'data:text/html;base64,...'` -> `PERMISSION_DENIED`
12. **Unscoped list query**: listing `/users/u1/evidences` without `where('ownerId', '==', uid)` or listing `/users` -> `PERMISSION_DENIED`
