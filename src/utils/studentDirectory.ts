import type {
  BranchId,
  Modality,
  MonthIndex,
  MovementRecord,
  PaymentMethod,
} from '../types/club';
import type { FirestoreStudentDoc } from '../data/firestoreService';
import { getDaysInMonth, MONTH_NAMES, roundCurrency } from './calendar';
import { getBranchLabel, sanitizeBranchId } from './branches';
import { getStudentDebt, getStudentTotalPaid } from './calculations';

export interface StudentLastPaymentInfo {
  amount: number;
  dateLabel: string;
  monthIndex: MonthIndex;
  year: number;
  day: number;
  modality: Modality;
  branch: BranchId;
  paymentMethod?: PaymentMethod;
  receiptNumber?: string;
  recordedAtMs: number;
}

export interface StudentDirectoryEntry {
  key: string;
  latestDocId: string;
  fullName: string;
  dni: string;
  phone: string;
  categoryShift: string;
  guardianName: string;
  photoKey: string;
  branch: BranchId;
  modality: Modality;
  boleta: string;
  usualPension: number;
  latestYear: number;
  latestMonthIndex: MonthIndex;
  records: FirestoreStudentDoc[];
  recordIds: Set<string>;
  lastPayment: StudentLastPaymentInfo | null;
}

export function normalizeSearchText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export function normalizeDniDigits(value: string): string {
  return value.replace(/\D/g, '').slice(0, 8);
}

export function isExactDniQuery(value: string): boolean {
  return /^\d{8}$/.test(value.trim());
}

function getStudentPeriodScore(doc: {
  year: number;
  monthIndex: MonthIndex;
  order?: number;
}): number {
  return doc.year * 10000 + doc.monthIndex * 100 + Math.min(doc.order ?? 0, 99);
}

function buildEntryKey(doc: {
  dni?: string;
  fullName: string;
  branch?: BranchId;
}): string {
  const cleanDni = (doc.dni ?? '').replace(/\D/g, '');
  if (cleanDni.length === 8) {
    return `dni:${cleanDni}`;
  }
  return `name:${sanitizeBranchId(doc.branch)}:${normalizeSearchText(doc.fullName)}`;
}

export function buildGlobalStudentDirectory(
  allStudentDocs: FirestoreStudentDoc[],
  allMovements: MovementRecord[]
): StudentDirectoryEntry[] {
  const groups = new Map<string, FirestoreStudentDoc[]>();

  for (const doc of allStudentDocs) {
    if (!doc.fullName.trim()) continue;
    const key = buildEntryKey(doc);
    const list = groups.get(key);
    if (list) {
      list.push(doc);
    } else {
      groups.set(key, [doc]);
    }
  }

  // Sort income movements newest first for fast lookup
  const incomeMovements = allMovements
    .filter((m) => m.type === 'INGRESO' && m.amount > 0)
    .sort((a, b) => b.recordedAtMs - a.recordedAtMs);

  const entries: StudentDirectoryEntry[] = [];

  for (const [key, docs] of groups.entries()) {
    const sortedDocs = [...docs].sort(
      (a, b) => getStudentPeriodScore(b) - getStudentPeriodScore(a)
    );
    const latest = sortedDocs[0];
    const recordIds = new Set(sortedDocs.map((d) => d.id));
    const normalizedName = normalizeSearchText(latest.fullName);

    // Pull best non-empty profile fields across historical records (newest first)
    const firstNonEmpty = (pick: (d: FirestoreStudentDoc) => string | undefined) => {
      for (const d of sortedDocs) {
        const val = (pick(d) ?? '').trim();
        if (val) return val;
      }
      return '';
    };

    const usualPensionDoc = sortedDocs.find((d) => d.pension > 0) ?? latest;

    // Find most recent recorded payment from movements first
    const matchedMovement = incomeMovements.find((m) => {
      if (m.studentId && recordIds.has(m.studentId)) return true;
      const mNorm = normalizeSearchText(m.subject);
      return (
        mNorm === normalizedName &&
        sortedDocs.some((d) => sanitizeBranchId(d.branch) === sanitizeBranchId(m.branch))
      );
    });

    let lastPayment: StudentLastPaymentInfo | null = null;
    if (matchedMovement) {
      lastPayment = {
        amount: roundCurrency(matchedMovement.amount),
        dateLabel: matchedMovement.dateLabel,
        monthIndex: matchedMovement.monthIndex,
        year: matchedMovement.year,
        day: matchedMovement.day,
        modality: matchedMovement.modality,
        branch: sanitizeBranchId(matchedMovement.branch),
        paymentMethod: matchedMovement.paymentMethod,
        receiptNumber: matchedMovement.receiptNumber,
        recordedAtMs: matchedMovement.recordedAtMs,
      };
    } else {
      // Fallback: inspect dailyPayments in sorted historical student docs
      for (const d of sortedDocs) {
        const paidDays = Object.entries(d.dailyPayments)
          .map(([dayStr, amt]) => ({ day: Number(dayStr), amt: Number(amt) }))
          .filter((x) => Number.isInteger(x.day) && x.amt > 0)
          .sort((a, b) => b.day - a.day);
        if (paidDays.length > 0) {
          const top = paidDays[0];
          const dd = String(top.day).padStart(2, '0');
          const mm = String(d.monthIndex + 1).padStart(2, '0');
          lastPayment = {
            amount: roundCurrency(top.amt),
            dateLabel: `${dd}/${mm}/${d.year}`,
            monthIndex: d.monthIndex,
            year: d.year,
            day: top.day,
            modality: d.modality,
            branch: sanitizeBranchId(d.branch),
            recordedAtMs: 0,
          };
          break;
        }
      }
    }

    entries.push({
      key,
      latestDocId: latest.id,
      fullName: latest.fullName.trim(),
      dni: firstNonEmpty((d) => d.dni),
      phone: firstNonEmpty((d) => d.phone),
      categoryShift: firstNonEmpty((d) => d.categoryShift),
      guardianName: firstNonEmpty((d) => d.guardianName),
      photoKey: firstNonEmpty((d) => d.photoKey),
      branch: sanitizeBranchId(latest.branch),
      modality: latest.modality,
      boleta: firstNonEmpty((d) => d.boleta),
      usualPension: roundCurrency(usualPensionDoc.pension),
      latestYear: latest.year,
      latestMonthIndex: latest.monthIndex,
      records: sortedDocs,
      recordIds,
      lastPayment,
    });
  }

  entries.sort((a, b) => a.fullName.localeCompare(b.fullName, 'es'));
  return entries;
}

export function findStudentEntryByDocId(
  directory: StudentDirectoryEntry[],
  docId?: string
): StudentDirectoryEntry | null {
  if (!docId) return null;
  return (
    directory.find((entry) => entry.latestDocId === docId || entry.recordIds.has(docId)) ??
    null
  );
}

export function findStudentEntryByExactDni(
  directory: StudentDirectoryEntry[],
  dni: string
): StudentDirectoryEntry | null {
  const clean = dni.trim();
  if (!/^\d{8}$/.test(clean)) return null;
  return directory.find((entry) => entry.dni === clean) ?? null;
}

export function filterStudentDirectory(
  directory: StudentDirectoryEntry[],
  rawQuery: string
): StudentDirectoryEntry[] {
  const trimmed = rawQuery.trim();
  if (!trimmed) return directory;
  const digitsOnly = trimmed.replace(/\D/g, '');
  const normQ = normalizeSearchText(trimmed);

  return directory.filter((entry) => {
    if (digitsOnly.length >= 3 && entry.dni.includes(digitsOnly)) {
      return true;
    }
    return (
      normalizeSearchText(entry.fullName).includes(normQ) ||
      normalizeSearchText(entry.dni).includes(normQ) ||
      normalizeSearchText(entry.boleta).includes(normQ) ||
      normalizeSearchText(entry.guardianName).includes(normQ) ||
      normalizeSearchText(entry.categoryShift).includes(normQ) ||
      normalizeSearchText(getBranchLabel(entry.branch)).includes(normQ)
    );
  });
}

export function getTargetMonthRecord(
  entry: StudentDirectoryEntry,
  targetYear: number,
  targetMonthIndex: MonthIndex,
  targetBranch: BranchId,
  targetModality: Modality
): FirestoreStudentDoc | null {
  return (
    entry.records.find(
      (r) =>
        r.year === targetYear &&
        r.monthIndex === targetMonthIndex &&
        sanitizeBranchId(r.branch) === targetBranch &&
        r.modality === targetModality
    ) ?? null
  );
}

export function getTargetMonthStatus(
  entry: StudentDirectoryEntry,
  targetYear: number,
  targetMonthIndex: MonthIndex,
  targetBranch: BranchId,
  targetModality: Modality,
  targetDay: number
) {
  const existingDoc = getTargetMonthRecord(
    entry,
    targetYear,
    targetMonthIndex,
    targetBranch,
    targetModality
  );
  const daysInMonth = getDaysInMonth(targetYear, targetMonthIndex);

  if (!existingDoc) {
    return {
      existsInTargetMonth: false,
      existingDoc: null,
      pension: entry.usualPension,
      paid: 0,
      debt: entry.usualPension,
      existingDayAmount: 0,
      isFullyPaid: false,
      sourcePeriodLabel: `${MONTH_NAMES[entry.latestMonthIndex]} ${entry.latestYear}`,
    };
  }

  const paid = getStudentTotalPaid(existingDoc, daysInMonth);
  const debt = getStudentDebt(existingDoc, daysInMonth);
  const existingDayAmount = existingDoc.dailyPayments[targetDay] || 0;

  return {
    existsInTargetMonth: true,
    existingDoc,
    pension: existingDoc.pension,
    paid,
    debt,
    existingDayAmount,
    isFullyPaid: existingDoc.pension > 0 && debt <= 0,
    sourcePeriodLabel: `${MONTH_NAMES[existingDoc.monthIndex]} ${existingDoc.year}`,
  };
}
