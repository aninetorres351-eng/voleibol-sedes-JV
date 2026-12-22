export type Modality = 'ACADEMIA' | 'VACACIONES';

export type BranchId = 'SAN_MIGUEL' | 'REBAZA_ACOSTA' | 'HUAYCAN';

export type BranchFilter = BranchId | 'ALL';

export type MonthIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

export type ActiveTab = MonthIndex | 'ANNUAL' | 'HISTORY';

export type MovementType = 'INGRESO' | 'EGRESO';

export type PaymentMethod = 'Efectivo' | 'Yape' | 'Transferencia';

export type UserRole = 'ADMINISTRADOR' | 'EDITOR' | 'SOLO_VISTA';

export interface StaffUserRecord {
  id: string;
  ownerId?: string;
  authUid?: string;
  fullName: string;
  usernameOrEmail: string;
  loginAlias?: string;
  role: UserRole;
  assignedBranch?: BranchId;
  pinSalt?: string;
  pinHash?: string;
  active: boolean;
}

export interface StaffMemberLink {
  authUid: string;
  ownerId: string;
  staffId: string;
  fullName: string;
  usernameOrEmail: string;
  loginAlias?: string;
  role: UserRole;
  assignedBranch?: BranchId;
  active: boolean;
}

export interface EvidenceDraft {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
}

export interface EvidenceRecord extends EvidenceDraft {
  id: string;
  ownerId?: string;
  branch: BranchId;
  movementId: string;
}

export interface MovementRecord {
  id: string;
  ownerId?: string;
  branch?: BranchId;
  type: MovementType;
  modality: Modality;
  year: number;
  monthIndex: MonthIndex;
  day: number;
  dateLabel: string;
  timeLabel: string;
  recordedAtMs: number;
  subject: string;
  amount: number;
  receiptNumber?: string;
  studentId?: string;
  paymentMethod?: PaymentMethod;
  recordedBy?: string;
  evidenceId?: string;
  evidenceName?: string;
  evidenceMimeType?: string;
}

export interface StudentPaymentRow {
  id: string;
  branch?: BranchId;
  boleta: string;
  fullName: string;
  dni?: string;
  phone?: string;
  categoryShift?: string;
  guardianName?: string;
  photoKey?: string;
  pension: number;
  dailyPayments: Record<number, number>;
  order?: number;
}

export interface ExpenseRow {
  id: string;
  branch?: BranchId;
  concept: string;
  dailyAmounts: Record<number, number>;
  order?: number;
}

export interface MonthLedgerData {
  students: StudentPaymentRow[];
  expenses: ExpenseRow[];
}

export type YearLedgerData = Record<number, MonthLedgerData>;

export interface ClubStoreData {
  clubName: string;
  logoDataUrl: string | null;
  selectedYear: number;
  selectedModality: Modality;
  selectedBranch?: BranchFilter;
  modalities: Record<Modality, Record<number, YearLedgerData>>;
  movements?: MovementRecord[];
  updatedAt: string;
}

export interface DayColumnInfo {
  day: number;
  weekdayIndex: number; // 0 = Domingo, 6 = Sábado
  weekdayShort: string;
  weekdayFull: string;
  isWeekend: boolean;
}

export interface MonthlySummaryRow {
  monthIndex: MonthIndex;
  monthName: string;
  daysInMonth: number;
  studentCount: number;
  totalExpected: number;
  totalIncome: number;
  totalDebt: number;
  totalExpenses: number;
  netBalance: number;
  cumulativeBalance: number;
}
