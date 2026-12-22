import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase/config';
import type {
  BranchFilter,
  BranchId,
  ClubStoreData,
  EvidenceRecord,
  ExpenseRow,
  Modality,
  MonthIndex,
  MovementRecord,
  PaymentMethod,
  StaffMemberLink,
  StaffUserRecord,
  StudentPaymentRow,
  UserRole,
  YearLedgerData,
} from '../types/club';
import { DEFAULT_MODALITY, DEFAULT_YEAR, generateId } from './storage';
import { createEmptyMonthLedger, createEmptyYearLedger } from '../utils/calculations';
import { roundCurrency } from '../utils/calendar';
import { DEFAULT_BRANCH, sanitizeBranchFilter, sanitizeBranchId } from '../utils/branches';
import { isValidEvidenceDataUrl } from '../utils/evidence';
import {
  isValidStudentPhotoDataUrl,
  setCachedStudentPhoto,
} from '../utils/studentPhoto';

export interface FirestoreStudentDoc {
  id: string;
  ownerId: string;
  branch: BranchId;
  modality: Modality;
  year: number;
  monthIndex: MonthIndex;
  scopeKey: string;
  boleta: string;
  fullName: string;
  dni: string;
  phone: string;
  categoryShift?: string;
  guardianName?: string;
  photoKey?: string;
  pension: number;
  dailyPayments: Record<number, number>;
  order: number;
}

export interface FirestoreExpenseDoc {
  id: string;
  ownerId: string;
  branch: BranchId;
  modality: Modality;
  year: number;
  monthIndex: MonthIndex;
  scopeKey: string;
  concept: string;
  dailyAmounts: Record<number, number>;
  order: number;
}

export interface UserProfilePrefs {
  clubName: string;
  selectedYear: number;
  selectedModality: Modality;
  selectedBranch: BranchFilter;
}

function sanitizePaymentMethod(raw: unknown): PaymentMethod | undefined {
  if (raw === 'Efectivo' || raw === 'Yape' || raw === 'Transferencia') {
    return raw;
  }
  return undefined;
}

function sanitizeUserRole(raw: unknown): UserRole {
  if (raw === 'ADMINISTRADOR' || raw === 'EDITOR' || raw === 'SOLO_VISTA') {
    return raw;
  }
  return 'SOLO_VISTA';
}

function sanitizeExactDigits(raw: unknown, exactLength: number): string {
  if (typeof raw !== 'string') return '';
  const digits = raw.replace(/\D/g, '');
  return digits.length === exactLength ? digits : '';
}

function sanitizeDailyMap(raw: Record<string | number, unknown> | undefined): Record<number, number> {
  const clean: Record<number, number> = {};
  if (!raw || typeof raw !== 'object') return clean;
  for (const [k, v] of Object.entries(raw)) {
    const day = Number(k);
    const amount = Number(v);
    if (
      Number.isInteger(day) &&
      day >= 1 &&
      day <= 31 &&
      Number.isFinite(amount) &&
      amount > 0
    ) {
      clean[day] = roundCurrency(amount);
    }
  }
  return clean;
}

export function buildScopeKey(modality: Modality, year: number): string {
  return `${modality}_${year}`;
}

export function isValidSafeLogoDataUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 20 &&
    value.length <= 700000 &&
    /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(value)
  );
}

export function subscribeGlobalClubConfig(
  onLogoChange: (logoDataUrl: string | null) => void
): Unsubscribe {
  const configRef = doc(db, 'configuracion', 'general');
  return onSnapshot(
    configRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onLogoChange(null);
        return;
      }
      const data = snapshot.data();
      if (isValidSafeLogoDataUrl(data.logoDataUrl)) {
        onLogoChange(data.logoDataUrl);
      } else {
        onLogoChange(null);
      }
    },
    () => {
      // Fall back gracefully to local/default crest if offline or unavailable
    }
  );
}

export async function saveGlobalClubLogo(logoDataUrl: string | null): Promise<void> {
  const path = 'configuracion/general';
  if (logoDataUrl !== null && !isValidSafeLogoDataUrl(logoDataUrl)) {
    throw new Error('La insignia excede el tamaño máximo permitido o tiene un formato inválido.');
  }
  try {
    await setDoc(doc(db, 'configuracion', 'general'), {
      logoDataUrl,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function getStaffMembership(
  authUid: string
): Promise<StaffMemberLink | null> {
  const path = `staffMembers/${authUid}`;
  try {
    const snap = await getDoc(doc(db, 'staffMembers', authUid));
    if (!snap.exists()) return null;
    const data = snap.data();
    const role = sanitizeUserRole(data.role);
    return {
      authUid: String(data.authUid ?? authUid),
      ownerId: String(data.ownerId ?? ''),
      staffId: String(data.staffId ?? authUid),
      fullName: String(data.fullName ?? ''),
      usernameOrEmail: String(data.usernameOrEmail ?? ''),
      loginAlias: typeof data.loginAlias === 'string' ? data.loginAlias : undefined,
      role,
      assignedBranch:
        role === 'ADMINISTRADOR' ? undefined : sanitizeBranchId(data.assignedBranch),
      active: Boolean(data.active ?? false),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function getStaffMembershipByEmail(
  email: string
): Promise<StaffMemberLink | null> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !normalizedEmail.includes('@')) return null;
  const path = `staffEmails/${normalizedEmail}`;
  try {
    const snap = await getDoc(doc(db, 'staffEmails', normalizedEmail));
    if (!snap.exists()) return null;
    const data = snap.data();
    const role = sanitizeUserRole(data.role);
    return {
      authUid: typeof data.authUid === 'string' ? data.authUid : '',
      ownerId: String(data.ownerId ?? ''),
      staffId: String(data.staffId ?? ''),
      fullName: String(data.fullName ?? ''),
      usernameOrEmail: String(data.email ?? normalizedEmail),
      loginAlias: typeof data.loginAlias === 'string' ? data.loginAlias : undefined,
      role,
      assignedBranch:
        role === 'ADMINISTRADOR' ? undefined : sanitizeBranchId(data.assignedBranch),
      active: Boolean(data.active ?? false),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function resolveStaffMembershipForUser(
  user: User
): Promise<StaffMemberLink | null> {
  const byUid = await getStaffMembership(user.uid);
  if (byUid) {
    return byUid;
  }
  if (user.email && user.emailVerified) {
    const byEmail = await getStaffMembershipByEmail(user.email);
    if (byEmail) {
      return {
        ...byEmail,
        authUid: byEmail.authUid || user.uid,
      };
    }
  }
  return null;
}

export async function getUserProfileReadOnly(uid: string): Promise<UserProfilePrefs> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      const data = snap.data();
      return {
        clubName:
          typeof data.clubName === 'string' && data.clubName.length > 0
            ? data.clubName
            : 'CLUB DE VOLEIBOL DE ALTO RENDIMIENTO',
        selectedYear:
          typeof data.selectedYear === 'number' ? data.selectedYear : DEFAULT_YEAR,
        selectedModality:
          data.selectedModality === 'VACACIONES' ? 'VACACIONES' : 'ACADEMIA',
        selectedBranch: sanitizeBranchFilter(data.selectedBranch),
      };
    }
    return {
      clubName: 'CLUB DE VOLEIBOL DE ALTO RENDIMIENTO',
      selectedYear: DEFAULT_YEAR,
      selectedModality: DEFAULT_MODALITY,
      selectedBranch: DEFAULT_BRANCH,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function ensureUserProfile(uid: string): Promise<UserProfilePrefs> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        clubName:
          typeof data.clubName === 'string' && data.clubName.length > 0
            ? data.clubName
            : 'CLUB DE VOLEIBOL DE ALTO RENDIMIENTO',
        selectedYear:
          typeof data.selectedYear === 'number' ? data.selectedYear : DEFAULT_YEAR,
        selectedModality:
          data.selectedModality === 'VACACIONES' ? 'VACACIONES' : 'ACADEMIA',
        selectedBranch: sanitizeBranchFilter(data.selectedBranch),
      };
    }

    const initial: UserProfilePrefs = {
      clubName: 'CLUB DE VOLEIBOL DE ALTO RENDIMIENTO',
      selectedYear: DEFAULT_YEAR,
      selectedModality: DEFAULT_MODALITY,
      selectedBranch: DEFAULT_BRANCH,
    };

    await setDoc(ref, {
      ownerId: uid,
      ...initial,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return initial;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updateUserProfilePreferences(
  uid: string,
  patch: Partial<UserProfilePrefs>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.clubName !== undefined) {
      payload.clubName = patch.clubName.trim().slice(0, 140) || 'CLUB DE VOLEIBOL DE ALTO RENDIMIENTO';
    }
    if (patch.selectedYear !== undefined) {
      payload.selectedYear = Math.trunc(patch.selectedYear);
    }
    if (patch.selectedModality !== undefined) {
      payload.selectedModality = patch.selectedModality;
    }
    if (patch.selectedBranch !== undefined) {
      payload.selectedBranch = sanitizeBranchFilter(patch.selectedBranch);
    }
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeUserCollections(
  uid: string,
  lockedBranch: BranchId | null,
  onStudents: (docs: FirestoreStudentDoc[]) => void,
  onExpenses: (docs: FirestoreExpenseDoc[]) => void,
  onMovements: (docs: MovementRecord[]) => void,
  onStaffUsers?: (docs: StaffUserRecord[]) => void
): Unsubscribe {
  const studentsPath = `users/${uid}/students`;
  const expensesPath = `users/${uid}/expenses`;
  const movementsPath = `users/${uid}/movements`;
  const staffPath = `users/${uid}/staffUsers`;

  const studentsQ = lockedBranch
    ? query(
        collection(db, 'users', uid, 'students'),
        where('ownerId', '==', uid),
        where('branch', '==', lockedBranch),
        limit(2000)
      )
    : query(
        collection(db, 'users', uid, 'students'),
        where('ownerId', '==', uid),
        limit(2000)
      );

  const expensesQ = lockedBranch
    ? query(
        collection(db, 'users', uid, 'expenses'),
        where('ownerId', '==', uid),
        where('branch', '==', lockedBranch),
        limit(1200)
      )
    : query(
        collection(db, 'users', uid, 'expenses'),
        where('ownerId', '==', uid),
        limit(1200)
      );

  const movementsQ = lockedBranch
    ? query(
        collection(db, 'users', uid, 'movements'),
        where('ownerId', '==', uid),
        where('branch', '==', lockedBranch),
        limit(2000)
      )
    : query(
        collection(db, 'users', uid, 'movements'),
        where('ownerId', '==', uid),
        limit(2000)
      );

  const staffQ = query(
    collection(db, 'users', uid, 'staffUsers'),
    where('ownerId', '==', uid),
    limit(100)
  );

  const unsubStudents = onSnapshot(
    studentsQ,
    (snapshot) => {
      const rawDocs = lockedBranch
        ? snapshot.docs.filter((d) => d.data().branch === lockedBranch)
        : snapshot.docs;
      const rows: FirestoreStudentDoc[] = rawDocs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          branch: sanitizeBranchId(data.branch),
          modality: data.modality === 'VACACIONES' ? 'VACACIONES' : 'ACADEMIA',
          year: Number(data.year ?? DEFAULT_YEAR),
          monthIndex: Number(data.monthIndex ?? 0) as MonthIndex,
          scopeKey: String(data.scopeKey ?? ''),
          boleta: String(data.boleta ?? ''),
          fullName: String(data.fullName ?? ''),
          dni: sanitizeExactDigits(data.dni, 8),
          phone: sanitizeExactDigits(data.phone, 9),
          categoryShift:
            typeof data.categoryShift === 'string'
              ? data.categoryShift.trim().slice(0, 80)
              : '',
          guardianName:
            typeof data.guardianName === 'string'
              ? data.guardianName.trim().slice(0, 120)
              : '',
          photoKey:
            typeof data.photoKey === 'string'
              ? data.photoKey.trim().slice(0, 128)
              : '',
          pension: roundCurrency(Number(data.pension ?? 0)),
          dailyPayments: sanitizeDailyMap(data.dailyPayments as Record<string, unknown>),
          order: Number(data.order ?? 0),
        };
      });
      rows.sort((a, b) => a.order - b.order);
      onStudents(rows);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, studentsPath);
    }
  );

  const unsubExpenses = onSnapshot(
    expensesQ,
    (snapshot) => {
      const rawDocs = lockedBranch
        ? snapshot.docs.filter((d) => d.data().branch === lockedBranch)
        : snapshot.docs;
      const rows: FirestoreExpenseDoc[] = rawDocs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          branch: sanitizeBranchId(data.branch),
          modality: data.modality === 'VACACIONES' ? 'VACACIONES' : 'ACADEMIA',
          year: Number(data.year ?? DEFAULT_YEAR),
          monthIndex: Number(data.monthIndex ?? 0) as MonthIndex,
          scopeKey: String(data.scopeKey ?? ''),
          concept: String(data.concept ?? ''),
          dailyAmounts: sanitizeDailyMap(data.dailyAmounts as Record<string, unknown>),
          order: Number(data.order ?? 0),
        };
      });
      rows.sort((a, b) => a.order - b.order);
      onExpenses(rows);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, expensesPath);
    }
  );

  const unsubMovements = onSnapshot(
    movementsQ,
    (snapshot) => {
      const rawDocs = lockedBranch
        ? snapshot.docs.filter((d) => d.data().branch === lockedBranch)
        : snapshot.docs;
      const rows: MovementRecord[] = rawDocs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          branch: sanitizeBranchId(data.branch),
          type: data.type === 'EGRESO' ? 'EGRESO' : 'INGRESO',
          modality: data.modality === 'VACACIONES' ? 'VACACIONES' : 'ACADEMIA',
          year: Number(data.year ?? DEFAULT_YEAR),
          monthIndex: Number(data.monthIndex ?? 0) as MonthIndex,
          day: Number(data.day ?? 1),
          dateLabel: String(data.dateLabel ?? ''),
          timeLabel: String(data.timeLabel ?? ''),
          recordedAtMs: Number(data.recordedAtMs ?? 0),
          subject: String(data.subject ?? ''),
          amount: roundCurrency(Number(data.amount ?? 0)),
          receiptNumber: typeof data.receiptNumber === 'string' ? data.receiptNumber : '',
          studentId: typeof data.studentId === 'string' ? data.studentId : '',
          paymentMethod: sanitizePaymentMethod(data.paymentMethod),
          recordedBy: typeof data.recordedBy === 'string' ? data.recordedBy : '',
          evidenceId: typeof data.evidenceId === 'string' ? data.evidenceId : '',
          evidenceName: typeof data.evidenceName === 'string' ? data.evidenceName : '',
          evidenceMimeType:
            typeof data.evidenceMimeType === 'string' ? data.evidenceMimeType : '',
        };
      });
      rows.sort((a, b) => b.recordedAtMs - a.recordedAtMs);
      onMovements(rows);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, movementsPath);
    }
  );

  const unsubStaff = onStaffUsers
    ? onSnapshot(
        staffQ,
        (snapshot) => {
          const rows: StaffUserRecord[] = snapshot.docs.map((d) => {
            const data = d.data();
            const role = sanitizeUserRole(data.role);
            return {
              id: d.id,
              ownerId: String(data.ownerId ?? uid),
              authUid: typeof data.authUid === 'string' ? data.authUid : undefined,
              fullName: String(data.fullName ?? ''),
              usernameOrEmail: String(data.usernameOrEmail ?? ''),
              loginAlias:
                typeof data.loginAlias === 'string' ? data.loginAlias : undefined,
              role,
              assignedBranch:
                role === 'ADMINISTRADOR'
                  ? undefined
                  : sanitizeBranchId(data.assignedBranch),
              pinSalt: typeof data.pinSalt === 'string' ? data.pinSalt : undefined,
              pinHash: typeof data.pinHash === 'string' ? data.pinHash : undefined,
              active: Boolean(data.active ?? true),
            };
          });
          rows.sort((a, b) => a.fullName.localeCompare(b.fullName));
          onStaffUsers(rows);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, staffPath);
        }
      )
    : () => {};

  return () => {
    unsubStudents();
    unsubExpenses();
    unsubMovements();
    unsubStaff();
  };
}

export function buildModalitiesTree(
  students: FirestoreStudentDoc[],
  expenses: FirestoreExpenseDoc[],
  ensureYear: number,
  branchFilter: BranchFilter = 'ALL'
): Record<Modality, Record<number, YearLedgerData>> {
  const modalities: Record<Modality, Record<number, YearLedgerData>> = {
    ACADEMIA: {
      [ensureYear]: createEmptyYearLedger(),
    },
    VACACIONES: {
      [ensureYear]: createEmptyYearLedger(),
    },
  };

  for (const stu of students) {
    if (branchFilter !== 'ALL' && stu.branch !== branchFilter) continue;
    const modMap = modalities[stu.modality];
    if (!modMap[stu.year]) {
      modMap[stu.year] = createEmptyYearLedger();
    }
    const monthLedger = modMap[stu.year][stu.monthIndex] ?? createEmptyMonthLedger();
    monthLedger.students.push({
      id: stu.id,
      branch: stu.branch,
      boleta: stu.boleta,
      fullName: stu.fullName,
      dni: stu.dni,
      phone: stu.phone,
      categoryShift: stu.categoryShift ?? '',
      guardianName: stu.guardianName ?? '',
      photoKey: stu.photoKey ?? '',
      pension: stu.pension,
      dailyPayments: stu.dailyPayments,
      order: stu.order,
    });
    modMap[stu.year][stu.monthIndex] = monthLedger;
  }

  for (const exp of expenses) {
    if (branchFilter !== 'ALL' && exp.branch !== branchFilter) continue;
    const modMap = modalities[exp.modality];
    if (!modMap[exp.year]) {
      modMap[exp.year] = createEmptyYearLedger();
    }
    const monthLedger = modMap[exp.year][exp.monthIndex] ?? createEmptyMonthLedger();
    monthLedger.expenses.push({
      id: exp.id,
      branch: exp.branch,
      concept: exp.concept,
      dailyAmounts: exp.dailyAmounts,
      order: exp.order,
    });
    modMap[exp.year][exp.monthIndex] = monthLedger;
  }

  return modalities;
}

export async function createStudentDoc(
  uid: string,
  branch: BranchId,
  modality: Modality,
  year: number,
  monthIndex: MonthIndex,
  student: StudentPaymentRow,
  order: number
): Promise<void> {
  const path = `users/${uid}/students/${student.id}`;
  const cleanName = student.fullName.trim().slice(0, 120);
  if (!cleanName) return;

  try {
    await setDoc(doc(db, 'users', uid, 'students', student.id), {
      ownerId: uid,
      branch: sanitizeBranchId(branch),
      modality,
      year: Math.trunc(year),
      monthIndex: Math.trunc(monthIndex),
      scopeKey: buildScopeKey(modality, Math.trunc(year)),
      boleta: student.boleta.trim().slice(0, 40),
      fullName: cleanName,
      dni: sanitizeExactDigits(student.dni ?? '', 8),
      phone: sanitizeExactDigits(student.phone ?? '', 9),
      categoryShift: (student.categoryShift ?? '').trim().slice(0, 80),
      guardianName: (student.guardianName ?? '').trim().slice(0, 120),
      photoKey: (student.photoKey ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128),
      pension: Math.max(0, roundCurrency(student.pension)),
      dailyPayments: sanitizeDailyMap(student.dailyPayments),
      order: Math.max(0, order),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createStudentsBatch(
  uid: string,
  branch: BranchId,
  modality: Modality,
  year: number,
  monthIndex: MonthIndex,
  students: Array<{ student: StudentPaymentRow; order: number }>
): Promise<void> {
  if (students.length === 0) return;
  const path = `users/${uid}/students`;
  const safeBranch = sanitizeBranchId(branch);
  try {
    const chunkSize = 400;
    for (let i = 0; i < students.length; i += chunkSize) {
      const chunk = students.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const item of chunk) {
        const cleanName = item.student.fullName.trim().slice(0, 120);
        if (!cleanName) continue;
        const ref = doc(db, 'users', uid, 'students', item.student.id);
        batch.set(ref, {
          ownerId: uid,
          branch: safeBranch,
          modality,
          year: Math.trunc(year),
          monthIndex: Math.trunc(monthIndex),
          scopeKey: buildScopeKey(modality, Math.trunc(year)),
          boleta: item.student.boleta.trim().slice(0, 40),
          fullName: cleanName,
          dni: sanitizeExactDigits(item.student.dni ?? '', 8),
          phone: sanitizeExactDigits(item.student.phone ?? '', 9),
          categoryShift: (item.student.categoryShift ?? '').trim().slice(0, 80),
          guardianName: (item.student.guardianName ?? '').trim().slice(0, 120),
          photoKey: (item.student.photoKey ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128),
          pension: Math.max(0, roundCurrency(item.student.pension)),
          dailyPayments: sanitizeDailyMap(item.student.dailyPayments),
          order: Math.max(0, item.order),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateStudentDoc(
  uid: string,
  studentId: string,
  patch: {
    boleta?: string;
    fullName?: string;
    dni?: string;
    phone?: string;
    categoryShift?: string;
    guardianName?: string;
    photoKey?: string;
    pension?: number;
    dailyPayments?: Record<number, number>;
    order?: number;
  }
): Promise<void> {
  const path = `users/${uid}/students/${studentId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.boleta !== undefined) {
      payload.boleta = patch.boleta.trim().slice(0, 40);
    }
    if (patch.fullName !== undefined) {
      const cleanName = patch.fullName.trim().slice(0, 120);
      if (!cleanName) return;
      payload.fullName = cleanName;
    }
    if (patch.dni !== undefined) {
      payload.dni = sanitizeExactDigits(patch.dni, 8);
    }
    if (patch.phone !== undefined) {
      payload.phone = sanitizeExactDigits(patch.phone, 9);
    }
    if (patch.categoryShift !== undefined) {
      payload.categoryShift = patch.categoryShift.trim().slice(0, 80);
    }
    if (patch.guardianName !== undefined) {
      payload.guardianName = patch.guardianName.trim().slice(0, 120);
    }
    if (patch.photoKey !== undefined) {
      payload.photoKey = patch.photoKey
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 128);
    }
    if (patch.pension !== undefined) {
      payload.pension = Math.max(0, roundCurrency(patch.pension));
    }
    if (patch.dailyPayments !== undefined) {
      payload.dailyPayments = sanitizeDailyMap(patch.dailyPayments);
    }
    if (patch.order !== undefined) {
      payload.order = Math.max(0, patch.order);
    }
    await updateDoc(doc(db, 'users', uid, 'students', studentId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStudentDoc(uid: string, studentId: string): Promise<void> {
  const path = `users/${uid}/students/${studentId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'students', studentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function getStudentPhotoDoc(
  uid: string,
  photoKey: string
): Promise<string | null> {
  const safeKey = photoKey.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeKey) return null;
  const path = `users/${uid}/studentPhotos/${safeKey}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'studentPhotos', safeKey));
    if (!snap.exists()) {
      setCachedStudentPhoto(safeKey, null);
      return null;
    }
    const data = snap.data();
    const url = typeof data.dataUrl === 'string' && isValidStudentPhotoDataUrl(data.dataUrl)
      ? data.dataUrl
      : null;
    setCachedStudentPhoto(safeKey, url);
    return url;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveStudentPhotoDoc(
  uid: string,
  branch: BranchId,
  photoKey: string,
  dataUrl: string,
  sizeBytes: number
): Promise<void> {
  const safeKey = photoKey.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeKey || !isValidStudentPhotoDataUrl(dataUrl)) {
    throw new Error('La foto no es válida o excede el tamaño máximo permitido.');
  }
  const safeSize = Math.min(220_000, Math.max(1, Math.trunc(sizeBytes)));
  const path = `users/${uid}/studentPhotos/${safeKey}`;
  const ref = doc(db, 'users', uid, 'studentPhotos', safeKey);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        dataUrl,
        sizeBytes: safeSize,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        branch: sanitizeBranchId(branch),
        studentKey: safeKey,
        dataUrl,
        sizeBytes: safeSize,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    setCachedStudentPhoto(safeKey, dataUrl);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStudentPhotoDoc(
  uid: string,
  photoKey: string
): Promise<void> {
  const safeKey = photoKey.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeKey) return;
  const path = `users/${uid}/studentPhotos/${safeKey}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'studentPhotos', safeKey));
    setCachedStudentPhoto(safeKey, null);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createExpenseDoc(
  uid: string,
  branch: BranchId,
  modality: Modality,
  year: number,
  monthIndex: MonthIndex,
  expense: ExpenseRow,
  order: number
): Promise<void> {
  const path = `users/${uid}/expenses/${expense.id}`;
  const cleanConcept = expense.concept.trim().slice(0, 200);
  if (!cleanConcept) return;

  try {
    await setDoc(doc(db, 'users', uid, 'expenses', expense.id), {
      ownerId: uid,
      branch: sanitizeBranchId(branch),
      modality,
      year: Math.trunc(year),
      monthIndex: Math.trunc(monthIndex),
      scopeKey: buildScopeKey(modality, Math.trunc(year)),
      concept: cleanConcept,
      dailyAmounts: sanitizeDailyMap(expense.dailyAmounts),
      order: Math.max(0, order),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateExpenseDoc(
  uid: string,
  expenseId: string,
  patch: {
    concept?: string;
    dailyAmounts?: Record<number, number>;
    order?: number;
  }
): Promise<void> {
  const path = `users/${uid}/expenses/${expenseId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.concept !== undefined) {
      const cleanConcept = patch.concept.trim().slice(0, 200);
      if (!cleanConcept) return;
      payload.concept = cleanConcept;
    }
    if (patch.dailyAmounts !== undefined) {
      payload.dailyAmounts = sanitizeDailyMap(patch.dailyAmounts);
    }
    if (patch.order !== undefined) {
      payload.order = Math.max(0, patch.order);
    }
    await updateDoc(doc(db, 'users', uid, 'expenses', expenseId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteExpenseDoc(uid: string, expenseId: string): Promise<void> {
  const path = `users/${uid}/expenses/${expenseId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'expenses', expenseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createEvidenceDoc(
  uid: string,
  evidence: Omit<EvidenceRecord, 'ownerId'>
): Promise<void> {
  const path = `users/${uid}/evidences/${evidence.id}`;
  if (!isValidEvidenceDataUrl(evidence.dataUrl)) {
    throw new Error('Archivo de evidencia inválido o demasiado pesado.');
  }
  const cleanFileName = evidence.fileName.trim().slice(0, 140) || 'comprobante';
  const safeSize = Math.min(1_000_000, Math.max(1, Math.trunc(evidence.sizeBytes)));

  try {
    await setDoc(doc(db, 'users', uid, 'evidences', evidence.id), {
      ownerId: uid,
      branch: sanitizeBranchId(evidence.branch),
      movementId: evidence.movementId.trim().slice(0, 128),
      fileName: cleanFileName,
      mimeType: evidence.mimeType,
      sizeBytes: safeSize,
      dataUrl: evidence.dataUrl,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function getEvidenceDoc(
  uid: string,
  evidenceId: string
): Promise<EvidenceRecord | null> {
  const path = `users/${uid}/evidences/${evidenceId}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'evidences', evidenceId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      id: snap.id,
      ownerId: String(data.ownerId ?? uid),
      branch: sanitizeBranchId(data.branch),
      movementId: String(data.movementId ?? ''),
      fileName: String(data.fileName ?? 'comprobante'),
      mimeType: String(data.mimeType ?? ''),
      sizeBytes: Number(data.sizeBytes ?? 0),
      dataUrl: String(data.dataUrl ?? ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function deleteEvidenceDoc(uid: string, evidenceId: string): Promise<void> {
  if (!evidenceId) return;
  const path = `users/${uid}/evidences/${evidenceId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'evidences', evidenceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createMovementDoc(
  uid: string,
  movement: Omit<MovementRecord, 'ownerId'>
): Promise<void> {
  const path = `users/${uid}/movements/${movement.id}`;
  const cleanSubject = movement.subject.trim().slice(0, 200);
  const safeAmount = roundCurrency(movement.amount);
  if (!cleanSubject || safeAmount <= 0) return;

  const payload: Record<string, unknown> = {
    ownerId: uid,
    branch: sanitizeBranchId(movement.branch),
    type: movement.type,
    modality: movement.modality,
    year: Math.trunc(movement.year),
    monthIndex: Math.trunc(movement.monthIndex),
    day: Math.min(31, Math.max(1, Math.trunc(movement.day))),
    dateLabel: movement.dateLabel.trim().slice(0, 20),
    timeLabel: movement.timeLabel.trim().slice(0, 20),
    recordedAtMs: Math.max(1, Math.trunc(movement.recordedAtMs)),
    subject: cleanSubject,
    amount: safeAmount,
    receiptNumber: (movement.receiptNumber ?? '').trim().slice(0, 40),
    studentId: (movement.studentId ?? '').trim().slice(0, 128),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (movement.paymentMethod) {
    payload.paymentMethod = movement.paymentMethod;
  }
  if (movement.recordedBy && movement.recordedBy.trim()) {
    payload.recordedBy = movement.recordedBy.trim().slice(0, 120);
  }
  if (movement.evidenceId && movement.evidenceId.trim()) {
    payload.evidenceId = movement.evidenceId.trim().slice(0, 128);
  }
  if (movement.evidenceName && movement.evidenceName.trim()) {
    payload.evidenceName = movement.evidenceName.trim().slice(0, 140);
  }
  if (movement.evidenceMimeType && movement.evidenceMimeType.trim()) {
    payload.evidenceMimeType = movement.evidenceMimeType.trim().slice(0, 80);
  }

  try {
    await setDoc(doc(db, 'users', uid, 'movements', movement.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMovementDoc(
  uid: string,
  movementId: string,
  patch: {
    amount?: number;
    receiptNumber?: string;
    paymentMethod?: PaymentMethod;
    subject?: string;
  }
): Promise<void> {
  const path = `users/${uid}/movements/${movementId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.amount !== undefined) {
      const safeAmount = roundCurrency(patch.amount);
      if (safeAmount <= 0) return;
      payload.amount = safeAmount;
    }
    if (patch.receiptNumber !== undefined) {
      payload.receiptNumber = patch.receiptNumber.trim().slice(0, 40);
    }
    if (patch.paymentMethod !== undefined) {
      payload.paymentMethod = patch.paymentMethod;
    }
    if (patch.subject !== undefined) {
      const cleanSubject = patch.subject.trim().slice(0, 200);
      if (!cleanSubject) return;
      payload.subject = cleanSubject;
    }
    await updateDoc(doc(db, 'users', uid, 'movements', movementId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMovementDoc(
  uid: string,
  movementId: string,
  evidenceId?: string
): Promise<void> {
  const path = `users/${uid}/movements/${movementId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'movements', movementId));
    if (evidenceId) {
      await deleteDoc(doc(db, 'users', uid, 'evidences', evidenceId));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createStaffUserDoc(
  uid: string,
  staff: Omit<StaffUserRecord, 'ownerId'>
): Promise<void> {
  const path = `users/${uid}/staffUsers/${staff.id}`;
  const cleanName = staff.fullName.trim().slice(0, 120);
  const cleanUsername = staff.usernameOrEmail.trim().toLowerCase().slice(0, 120);
  const cleanAlias = (staff.loginAlias ?? cleanUsername).trim().slice(0, 120);
  if (!cleanName || !cleanUsername) return;

  const cleanRole = sanitizeUserRole(staff.role);
  const canCreateWithoutUid =
    cleanRole === 'ADMINISTRADOR' && cleanUsername.includes('@');
  if (!staff.authUid && (!staff.pinSalt || !staff.pinHash) && !canCreateWithoutUid) {
    return;
  }

  const safeBranch =
    cleanRole === 'ADMINISTRADOR' ? undefined : sanitizeBranchId(staff.assignedBranch);

  const staffPayload: Record<string, unknown> = {
    ownerId: uid,
    fullName: cleanName,
    usernameOrEmail: cleanUsername,
    loginAlias: cleanAlias,
    role: cleanRole,
    active: Boolean(staff.active),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (staff.authUid) {
    staffPayload.authUid = staff.authUid.trim().slice(0, 128);
  }
  if (safeBranch) {
    staffPayload.assignedBranch = safeBranch;
  }
  if (staff.pinSalt && staff.pinHash) {
    staffPayload.pinSalt = staff.pinSalt.slice(0, 64);
    staffPayload.pinHash = staff.pinHash.slice(0, 128);
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', uid, 'staffUsers', staff.id), staffPayload);

    if (staff.authUid) {
      const authUid = staff.authUid.trim().slice(0, 128);
      const memberPayload: Record<string, unknown> = {
        authUid,
        ownerId: uid,
        staffId: staff.id,
        fullName: cleanName,
        usernameOrEmail: cleanUsername,
        loginAlias: cleanAlias,
        role: cleanRole,
        active: Boolean(staff.active),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (safeBranch) {
        memberPayload.assignedBranch = safeBranch;
      }
      batch.set(doc(db, 'staffMembers', authUid), memberPayload);
    }

    if (cleanUsername.includes('@')) {
      const emailPayload: Record<string, unknown> = {
        email: cleanUsername,
        ownerId: uid,
        staffId: staff.id,
        fullName: cleanName,
        loginAlias: cleanAlias,
        role: cleanRole,
        active: Boolean(staff.active),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (staff.authUid) {
        emailPayload.authUid = staff.authUid.trim().slice(0, 128);
      }
      if (safeBranch) {
        emailPayload.assignedBranch = safeBranch;
      }
      batch.set(doc(db, 'staffEmails', cleanUsername), emailPayload);
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStaffUserDoc(
  uid: string,
  staffId: string,
  patch: {
    authUid?: string;
    fullName?: string;
    usernameOrEmail?: string;
    loginAlias?: string;
    role?: UserRole;
    assignedBranch?: BranchId;
    pinSalt?: string;
    pinHash?: string;
    active?: boolean;
  }
): Promise<void> {
  const path = `users/${uid}/staffUsers/${staffId}`;
  try {
    const staffRef = doc(db, 'users', uid, 'staffUsers', staffId);
    const existingSnap = await getDoc(staffRef);
    const existingData = existingSnap.exists() ? existingSnap.data() : undefined;

    const resolvedAuthUid =
      (patch.authUid || (typeof existingData?.authUid === 'string' ? existingData.authUid : ''))
        .trim()
        .slice(0, 128);
    const resolvedEmail = (
      patch.usernameOrEmail ||
      (typeof existingData?.usernameOrEmail === 'string' ? existingData.usernameOrEmail : '')
    )
      .trim()
      .toLowerCase()
      .slice(0, 120);
    const resolvedName = (
      patch.fullName ?? (typeof existingData?.fullName === 'string' ? existingData.fullName : '')
    )
      .trim()
      .slice(0, 120);
    const resolvedAlias = (
      patch.loginAlias ??
      (typeof existingData?.loginAlias === 'string' ? existingData.loginAlias : resolvedEmail)
    )
      .trim()
      .slice(0, 120);
    const nextRole =
      patch.role !== undefined
        ? sanitizeUserRole(patch.role)
        : sanitizeUserRole(existingData?.role);
    const nextBranch =
      nextRole === 'ADMINISTRADOR'
        ? undefined
        : sanitizeBranchId(patch.assignedBranch ?? existingData?.assignedBranch);
    const nextActive =
      patch.active !== undefined ? Boolean(patch.active) : Boolean(existingData?.active ?? true);

    const staffPayload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    const memberPayload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    const emailUpdatePayload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };

    if (patch.fullName !== undefined) {
      const clean = patch.fullName.trim().slice(0, 120);
      if (!clean) return;
      staffPayload.fullName = clean;
      memberPayload.fullName = clean;
      emailUpdatePayload.fullName = clean;
    }
    if (patch.usernameOrEmail !== undefined) {
      const clean = patch.usernameOrEmail.trim().toLowerCase().slice(0, 120);
      if (!clean) return;
      staffPayload.usernameOrEmail = clean;
      memberPayload.usernameOrEmail = clean;
    }
    if (patch.loginAlias !== undefined) {
      const clean = patch.loginAlias.trim().slice(0, 120);
      staffPayload.loginAlias = clean;
      memberPayload.loginAlias = clean;
      emailUpdatePayload.loginAlias = clean;
    }
    if (patch.role !== undefined) {
      staffPayload.role = nextRole;
      memberPayload.role = nextRole;
      emailUpdatePayload.role = nextRole;
      if (nextRole === 'ADMINISTRADOR') {
        staffPayload.assignedBranch = deleteField();
        memberPayload.assignedBranch = deleteField();
        emailUpdatePayload.assignedBranch = deleteField();
      } else if (nextBranch) {
        staffPayload.assignedBranch = nextBranch;
        memberPayload.assignedBranch = nextBranch;
        emailUpdatePayload.assignedBranch = nextBranch;
      }
    } else if (patch.assignedBranch !== undefined && nextRole !== 'ADMINISTRADOR') {
      const cleanBranch = sanitizeBranchId(patch.assignedBranch);
      staffPayload.assignedBranch = cleanBranch;
      memberPayload.assignedBranch = cleanBranch;
      emailUpdatePayload.assignedBranch = cleanBranch;
    }
    if (patch.pinSalt !== undefined && patch.pinHash !== undefined) {
      staffPayload.pinSalt = patch.pinSalt.slice(0, 64);
      staffPayload.pinHash = patch.pinHash.slice(0, 128);
    }
    if (patch.active !== undefined) {
      staffPayload.active = nextActive;
      memberPayload.active = nextActive;
      emailUpdatePayload.active = nextActive;
    }

    const emailDocRef =
      resolvedEmail && resolvedEmail.includes('@')
        ? doc(db, 'staffEmails', resolvedEmail)
        : null;
    const emailSnap = emailDocRef ? await getDoc(emailDocRef) : null;

    const batch = writeBatch(db);
    batch.update(staffRef, staffPayload);
    if (resolvedAuthUid) {
      batch.update(doc(db, 'staffMembers', resolvedAuthUid), memberPayload);
    }
    if (emailDocRef && resolvedName) {
      if (emailSnap?.exists()) {
        batch.update(emailDocRef, emailUpdatePayload);
      } else {
        const emailCreatePayload: Record<string, unknown> = {
          email: resolvedEmail,
          ownerId: uid,
          staffId,
          fullName: resolvedName,
          loginAlias: resolvedAlias,
          role: nextRole,
          active: nextActive,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (resolvedAuthUid) {
          emailCreatePayload.authUid = resolvedAuthUid;
        }
        if (nextBranch) {
          emailCreatePayload.assignedBranch = nextBranch;
        }
        batch.set(emailDocRef, emailCreatePayload);
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStaffUserDoc(
  uid: string,
  staffId: string,
  authUid?: string,
  usernameOrEmail?: string
): Promise<void> {
  const path = `users/${uid}/staffUsers/${staffId}`;
  try {
    const cleanEmail = (usernameOrEmail ?? '').trim().toLowerCase();
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'staffUsers', staffId));
    if (authUid) {
      batch.delete(doc(db, 'staffMembers', authUid));
    }
    if (cleanEmail && cleanEmail.includes('@')) {
      batch.delete(doc(db, 'staffEmails', cleanEmail));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearAllUserDocs(uid: string): Promise<void> {
  const stuPath = `users/${uid}/students`;
  const expPath = `users/${uid}/expenses`;
  const movPath = `users/${uid}/movements`;
  const evPath = `users/${uid}/evidences`;
  try {
    const [stuSnap, expSnap, movSnap, evSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'students'), where('ownerId', '==', uid), limit(2000))),
      getDocs(query(collection(db, 'users', uid, 'expenses'), where('ownerId', '==', uid), limit(1200))),
      getDocs(query(collection(db, 'users', uid, 'movements'), where('ownerId', '==', uid), limit(2000))),
      getDocs(query(collection(db, 'users', uid, 'evidences'), where('ownerId', '==', uid), limit(2000))),
    ]);

    const refs = [
      ...stuSnap.docs.map((d) => d.ref),
      ...expSnap.docs.map((d) => d.ref),
      ...movSnap.docs.map((d) => d.ref),
      ...evSnap.docs.map((d) => d.ref),
    ];
    const chunkSize = 400;
    for (let i = 0; i < refs.length; i += chunkSize) {
      const batch = writeBatch(db);
      for (const ref of refs.slice(i, i + chunkSize)) {
        batch.delete(ref);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${stuPath} | ${expPath} | ${movPath} | ${evPath}`);
  }
}

export async function restoreBackupToFirestore(
  uid: string,
  parsedBackup: Partial<ClubStoreData> & { years?: Record<number, YearLedgerData> },
  fallbackModality: Modality,
  fallbackBranch: BranchId = DEFAULT_BRANCH
): Promise<void> {
  await clearAllUserDocs(uid);

  const modalitiesToWrite: Record<Modality, Record<number, YearLedgerData>> = {
    ACADEMIA: {},
    VACACIONES: {},
  };

  if (parsedBackup.modalities) {
    if (parsedBackup.modalities.ACADEMIA) {
      modalitiesToWrite.ACADEMIA = parsedBackup.modalities.ACADEMIA;
    }
    if (parsedBackup.modalities.VACACIONES) {
      modalitiesToWrite.VACACIONES = parsedBackup.modalities.VACACIONES;
    }
  } else if (parsedBackup.years) {
    modalitiesToWrite[fallbackModality] = parsedBackup.years;
  }

  const writeItems: Array<() => { ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = [];

  (['ACADEMIA', 'VACACIONES'] as const).forEach((modality) => {
    const yearsMap = modalitiesToWrite[modality] || {};
    Object.entries(yearsMap).forEach(([yearStr, yearLedger]) => {
      const year = Math.trunc(Number(yearStr));
      if (!Number.isFinite(year) || year < 2000 || year > 2100) return;

      for (let m = 0; m < 12; m++) {
        const monthLedger = yearLedger?.[m];
        if (!monthLedger) continue;

        (monthLedger.students || []).forEach((stu, idx) => {
          const cleanName = (stu.fullName || '').trim().slice(0, 120);
          if (!cleanName) return;
          const docId = generateId('stu');
          const branch = sanitizeBranchId(stu.branch ?? fallbackBranch);
          writeItems.push(() => ({
            ref: doc(db, 'users', uid, 'students', docId),
            data: {
              ownerId: uid,
              branch,
              modality,
              year,
              monthIndex: m,
              scopeKey: buildScopeKey(modality, year),
              boleta: (stu.boleta || '').trim().slice(0, 40),
              fullName: cleanName,
              dni: sanitizeExactDigits(stu.dni ?? '', 8),
              phone: sanitizeExactDigits(stu.phone ?? '', 9),
              pension: Math.max(0, roundCurrency(Number(stu.pension || 0))),
              dailyPayments: sanitizeDailyMap(stu.dailyPayments),
              order: typeof stu.order === 'number' ? stu.order : idx + 1,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
          }));
        });

        (monthLedger.expenses || []).forEach((exp, idx) => {
          const cleanConcept = (exp.concept || '').trim().slice(0, 200);
          if (!cleanConcept) return;
          const docId = generateId('exp');
          const branch = sanitizeBranchId(exp.branch ?? fallbackBranch);
          writeItems.push(() => ({
            ref: doc(db, 'users', uid, 'expenses', docId),
            data: {
              ownerId: uid,
              branch,
              modality,
              year,
              monthIndex: m,
              scopeKey: buildScopeKey(modality, year),
              concept: cleanConcept,
              dailyAmounts: sanitizeDailyMap(exp.dailyAmounts),
              order: typeof exp.order === 'number' ? exp.order : idx + 1,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
          }));
        });
      }
    });
  });

  if (Array.isArray(parsedBackup.movements)) {
    parsedBackup.movements.forEach((mov) => {
      const cleanSubject = (mov.subject || '').trim().slice(0, 200);
      const safeAmount = roundCurrency(Number(mov.amount || 0));
      const year = Math.trunc(Number(mov.year));
      const monthIndex = Math.trunc(Number(mov.monthIndex));
      const day = Math.trunc(Number(mov.day));
      if (
        !cleanSubject ||
        safeAmount <= 0 ||
        !Number.isFinite(year) ||
        year < 2000 ||
        year > 2100 ||
        monthIndex < 0 ||
        monthIndex > 11 ||
        day < 1 ||
        day > 31
      ) {
        return;
      }
      const docId = generateId('mov');
      const pm = sanitizePaymentMethod(mov.paymentMethod);
      const rb = typeof mov.recordedBy === 'string' ? mov.recordedBy.trim().slice(0, 120) : '';
      const branch = sanitizeBranchId(mov.branch ?? fallbackBranch);
      writeItems.push(() => {
        const movData: Record<string, unknown> = {
          ownerId: uid,
          branch,
          type: mov.type === 'EGRESO' ? 'EGRESO' : 'INGRESO',
          modality: mov.modality === 'VACACIONES' ? 'VACACIONES' : 'ACADEMIA',
          year,
          monthIndex,
          day,
          dateLabel:
            String(mov.dateLabel || '').slice(0, 20) ||
            `${String(day).padStart(2, '0')}/${String(monthIndex + 1).padStart(2, '0')}/${year}`,
          timeLabel: String(mov.timeLabel || '').slice(0, 20) || '12:00 PM',
          recordedAtMs: Math.max(1, Math.trunc(Number(mov.recordedAtMs || Date.now()))),
          subject: cleanSubject,
          amount: safeAmount,
          receiptNumber: String(mov.receiptNumber || '').trim().slice(0, 40),
          studentId: String(mov.studentId || '').trim().slice(0, 128),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (pm) movData.paymentMethod = pm;
        if (rb) movData.recordedBy = rb;
        return {
          ref: doc(db, 'users', uid, 'movements', docId),
          data: movData,
        };
      });
    });
  }

  const path = `users/${uid}/students`;
  try {
    const chunkSize = 400;
    for (let i = 0; i < writeItems.length; i += chunkSize) {
      const batch = writeBatch(db);
      for (const mk of writeItems.slice(i, i + chunkSize)) {
        const { ref, data } = mk();
        batch.set(ref, data);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function normalizeTestLabel(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export async function cleanupLegacyDec2026TestDocs(
  uid: string,
  students: FirestoreStudentDoc[],
  expenses: FirestoreExpenseDoc[],
  movements: MovementRecord[]
): Promise<number> {
  const legacyStudentNames = new Set(['luis mi torres', 'manuel']);
  const legacyExpenseConcepts = new Set(['pago profesor']);
  const legacyMovementSubjects = new Set([
    'luis mi torres',
    'manuel',
    'pago profesor',
  ]);

  const studentsToDelete = students.filter(
    (s) =>
      s.year === 2026 &&
      s.monthIndex === 11 &&
      s.branch === 'SAN_MIGUEL' &&
      legacyStudentNames.has(normalizeTestLabel(s.fullName))
  );
  const deletedStudentIds = new Set(studentsToDelete.map((s) => s.id));

  const expensesToDelete = expenses.filter(
    (e) =>
      e.year === 2026 &&
      e.monthIndex === 11 &&
      e.branch === 'SAN_MIGUEL' &&
      legacyExpenseConcepts.has(normalizeTestLabel(e.concept))
  );

  const movementsToDelete = movements.filter(
    (m) =>
      m.year === 2026 &&
      m.monthIndex === 11 &&
      m.branch === 'SAN_MIGUEL' &&
      (legacyMovementSubjects.has(normalizeTestLabel(m.subject)) ||
        (m.studentId ? deletedStudentIds.has(m.studentId) : false))
  );

  const refs = [
    ...studentsToDelete.map((s) => doc(db, 'users', uid, 'students', s.id)),
    ...expensesToDelete.map((e) => doc(db, 'users', uid, 'expenses', e.id)),
    ...movementsToDelete.map((m) => doc(db, 'users', uid, 'movements', m.id)),
    ...movementsToDelete
      .filter((m) => Boolean(m.evidenceId))
      .map((m) => doc(db, 'users', uid, 'evidences', m.evidenceId!)),
  ];

  if (refs.length === 0) return 0;

  const path = `users/${uid}/students`;
  try {
    const chunkSize = 400;
    for (let i = 0; i < refs.length; i += chunkSize) {
      const batch = writeBatch(db);
      for (const ref of refs.slice(i, i + chunkSize)) {
        batch.delete(ref);
      }
      await batch.commit();
    }
    return refs.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    return 0;
  }
}
