import React, { useMemo, useState } from 'react';
import type {
  BranchFilter,
  BranchId,
  EvidenceDraft,
  Modality,
  MonthIndex,
  MonthLedgerData,
  MovementRecord,
  PaymentMethod,
  UserRole,
  YearLedgerData,
} from '../types/club';
import type { FirestoreStudentDoc } from '../data/firestoreService';
import type { StudentDirectoryEntry } from '../utils/studentDirectory';
import { formatSoles, getMonthDays, MONTH_NAMES, roundCurrency } from '../utils/calendar';
import {
  BRANCH_IDS,
  getBranchBadgeClasses,
  getBranchLabel,
  sanitizeBranchId,
} from '../utils/branches';
import { getMonthlyExpenseSummary, getMonthlyIncomeSummary } from '../utils/calculations';
import { IncomeMatrixTable } from './IncomeMatrixTable';
import { ExpensesMatrixTable } from './ExpensesMatrixTable';
import {
  AddExpenseModal,
  AddStudentModal,
  ImportStudentsModal,
  RegisterPaymentModal,
} from './Modals';
import { StudentAccountModal } from './StudentAccountModal';

interface MonthlyViewProps {
  workspaceOwnerId: string;
  year: number;
  modality: Modality;
  selectedBranch: BranchFilter;
  monthIndex: MonthIndex;
  ledger: MonthLedgerData;
  yearsData: Record<number, YearLedgerData>;
  allStudentDocs: FirestoreStudentDoc[];
  allMovements: MovementRecord[];
  monthIncomeMovements: MovementRecord[];
  userRole: UserRole;
  onUpdateStudentField: (
    studentId: string,
    field: 'boleta' | 'fullName' | 'pension',
    value: string | number
  ) => void;
  onUpdateStudentContact: (
    studentId: string,
    dni: string,
    phone: string,
    categoryShift: string,
    guardianName: string
  ) => void;
  onDeleteStudent: (studentId: string) => void;
  onAddStudent: (payload: {
    targetBranch: BranchId;
    boleta: string;
    fullName: string;
    dni: string;
    phone: string;
    categoryShift: string;
    guardianName: string;
    pension: number;
    initialYear?: number;
    initialMonthIndex?: MonthIndex;
    initialDay?: number;
    initialAmount?: number;
    initialReceiptNumber?: string;
    initialPaymentMethod?: PaymentMethod;
    initialEvidence?: EvidenceDraft;
    photoDraft?: { dataUrl: string; sizeBytes: number };
  }) => StudentDirectoryEntry | null;
  onSaveStudentPhoto: (params: {
    targetBranch: BranchId;
    dni: string;
    docIds: string[];
    currentPhotoKey: string;
    dataUrl: string;
    sizeBytes: number;
  }) => Promise<string | null>;
  onDeleteStudentPhoto: (params: {
    docIds: string[];
    currentPhotoKey: string;
  }) => Promise<void>;
  onImportStudents: (
    students: Array<{
      fullName: string;
      dni?: string;
      phone?: string;
      categoryShift?: string;
      guardianName?: string;
      photoKey?: string;
      pension: number;
    }>,
    targetBranch: BranchId
  ) => void;
  onUpdateExpenseConcept: (expenseId: string, concept: string) => void;
  onUpdateDailyExpense: (expenseId: string, day: number, amount: number) => void;
  onDeleteExpense: (expenseId: string) => void;
  onAddExpense: (payload: {
    targetBranch: BranchId;
    targetYear: number;
    targetMonthIndex: MonthIndex;
    day: number;
    concept: string;
    amount?: number;
    paymentMethod: PaymentMethod;
  }) => void;
  onSaveQuickPayment: (payload: {
    targetBranch: BranchId;
    targetYear: number;
    targetMonthIndex: MonthIndex;
    day: number;
    studentId?: string;
    studentName: string;
    dni?: string;
    phone?: string;
    categoryShift?: string;
    guardianName?: string;
    photoKey?: string;
    pension: number;
    amount: number;
    receiptNumber: string;
    paymentMethod: PaymentMethod;
    evidence?: EvidenceDraft;
  }) => void;
  onUpdateStudentInstallment: (
    studentId: string,
    movement: MovementRecord,
    nextAmount: number,
    nextReceiptNumber: string,
    nextPaymentMethod: PaymentMethod
  ) => void;
  onDeleteStudentInstallment: (
    studentId: string,
    movement: MovementRecord
  ) => void;
  onViewEvidence: (movement: MovementRecord) => void;
  onJumpToToday: () => void;
  jumpToTodaySignal: number;
  focusedDay?: number | null;
}

type SectionViewMode = 'BOTH' | 'INCOME' | 'EXPENSES';

export const MonthlyView: React.FC<MonthlyViewProps> = ({
  workspaceOwnerId,
  year,
  modality,
  selectedBranch,
  monthIndex,
  ledger,
  yearsData,
  allStudentDocs,
  allMovements,
  monthIncomeMovements,
  userRole,
  onUpdateStudentField,
  onUpdateStudentContact,
  onDeleteStudent,
  onAddStudent,
  onSaveStudentPhoto,
  onDeleteStudentPhoto,
  onImportStudents,
  onUpdateExpenseConcept,
  onUpdateDailyExpense,
  onDeleteExpense,
  onAddExpense,
  onSaveQuickPayment,
  onUpdateStudentInstallment,
  onDeleteStudentInstallment,
  onViewEvidence,
  onJumpToToday,
  jumpToTodaySignal,
  focusedDay = null,
}) => {
  const canEdit = userRole !== 'SOLO_VISTA';
  const [viewMode, setViewMode] = useState<SectionViewMode>('BOTH');
  const [isAddStudentOpen, setIsAddStudentOpen] = useState(false);
  const [isImportStudentsOpen, setIsImportStudentsOpen] = useState(false);
  const [isAddExpenseOpen, setIsAddExpenseOpen] = useState(false);
  const [isRegisterPaymentOpen, setIsRegisterPaymentOpen] = useState(false);
  const [paymentPreset, setPaymentPreset] = useState<{
    studentId?: string;
    studentOverride?: StudentDirectoryEntry | null;
    dateStr?: string;
  } | null>(null);
  const [createStudentFromPayment, setCreateStudentFromPayment] = useState<{
    prefillDni: string;
    dateStr: string;
  } | null>(null);
  const [accountStudentId, setAccountStudentId] = useState<string | null>(null);

  const days = useMemo(() => getMonthDays(year, monthIndex), [year, monthIndex]);
  const daysInMonth = days.length;

  const incomeSummary = useMemo(
    () => getMonthlyIncomeSummary(ledger.students, daysInMonth),
    [ledger.students, daysInMonth]
  );

  const expenseSummary = useMemo(
    () => getMonthlyExpenseSummary(ledger.expenses, daysInMonth),
    [ledger.expenses, daysInMonth]
  );

  const netBalance = roundCurrency(
    incomeSummary.totalPaid - expenseSummary.totalExpenses
  );

  const branchBreakdown = useMemo(() => {
    if (selectedBranch !== 'ALL') return [];
    return BRANCH_IDS.map((b) => {
      const bStudents = ledger.students.filter(
        (s) => sanitizeBranchId(s.branch) === b
      );
      const bExpenses = ledger.expenses.filter(
        (e) => sanitizeBranchId(e.branch) === b
      );
      const inc = getMonthlyIncomeSummary(bStudents, daysInMonth);
      const exp = getMonthlyExpenseSummary(bExpenses, daysInMonth);
      return {
        branch: b,
        studentCount: bStudents.length,
        income: inc.totalPaid,
        debt: inc.totalDebt,
        expenses: exp.totalExpenses,
        net: roundCurrency(inc.totalPaid - exp.totalExpenses),
      };
    });
  }, [selectedBranch, ledger.students, ledger.expenses, daysInMonth]);

  const accountStudent = useMemo(
    () => ledger.students.find((s) => s.id === accountStudentId) ?? null,
    [ledger.students, accountStudentId]
  );

  const accountStudentMovements = useMemo(() => {
    if (!accountStudent) return [];
    const normalized = accountStudent.fullName.trim().toLowerCase();
    const stuBranch = sanitizeBranchId(accountStudent.branch);
    return monthIncomeMovements.filter(
      (m) =>
        sanitizeBranchId(m.branch) === stuBranch &&
        ((m.studentId && m.studentId === accountStudent.id) ||
          m.subject.trim().toLowerCase() === normalized)
    );
  }, [accountStudent, monthIncomeMovements]);

  const matchingAccountDocIds = useMemo(() => {
    if (!accountStudent) return [];
    const stuBranch = sanitizeBranchId(accountStudent.branch);
    const cleanDni = (accountStudent.dni ?? '').replace(/\D/g, '');
    const normName = accountStudent.fullName.trim().toLowerCase();
    const ids = new Set<string>([accountStudent.id]);
    for (const d of allStudentDocs) {
      const sameId = d.id === accountStudent.id;
      const sameDni = cleanDni.length === 8 && (d.dni ?? '').replace(/\D/g, '') === cleanDni;
      const sameBranchName =
        sanitizeBranchId(d.branch) === stuBranch &&
        d.fullName.trim().toLowerCase() === normName;
      if (sameId || sameDni || sameBranchName) {
        ids.add(d.id);
      }
    }
    return Array.from(ids);
  }, [accountStudent, allStudentDocs]);

  const openQuickPaymentForCell = (studentId: string, day: number) => {
    const mm = String(monthIndex + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    setPaymentPreset({
      studentId,
      dateStr: `${year}-${mm}-${dd}`,
    });
    setIsRegisterPaymentOpen(true);
  };

  return (
    <div className="space-y-5">
      {/* Monthly KPI Strip & View Switch */}
      <div className="flex flex-col xl:flex-row xl:items-stretch justify-between gap-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 flex-1">
          <div className="bg-gradient-to-br from-white to-emerald-50/70 border border-emerald-300 rounded-2xl px-4 py-3.5 shadow-sm">
            <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
              Ingresos ({MONTH_NAMES[monthIndex]})
            </div>
            <div className="text-lg sm:text-xl font-extrabold font-mono text-emerald-700 tabular-nums mt-1">
              {formatSoles(incomeSummary.totalPaid)}
            </div>
          </div>

          <div className="bg-gradient-to-br from-white to-rose-50/70 border border-rose-300 rounded-2xl px-4 py-3.5 shadow-sm">
            <div className="text-[11px] font-bold uppercase tracking-wide text-rose-800">
              Egresos del Mes
            </div>
            <div className="text-lg sm:text-xl font-extrabold font-mono text-rose-700 tabular-nums mt-1">
              {formatSoles(expenseSummary.totalExpenses)}
            </div>
          </div>

          <div
            className={`rounded-2xl px-4 py-3.5 shadow-sm border ${
              netBalance >= 0
                ? 'bg-gradient-to-br from-white to-blue-50/80 border-blue-300'
                : 'bg-gradient-to-br from-white to-rose-50/80 border-rose-300'
            }`}
          >
            <div className="text-[11px] font-bold uppercase tracking-wide text-[#0B1F44]">
              Saldo Neto del Mes
            </div>
            <div
              className={`text-lg sm:text-xl font-extrabold font-mono tabular-nums mt-1 ${
                netBalance >= 0 ? 'text-[#0B1F44]' : 'text-rose-700'
              }`}
            >
              {formatSoles(netBalance)}
            </div>
          </div>

          <div
            className={`rounded-2xl px-4 py-3.5 shadow-sm border ${
              incomeSummary.totalDebt > 0
                ? 'bg-gradient-to-br from-white to-amber-50/80 border-amber-300'
                : 'bg-gradient-to-br from-white to-emerald-50/60 border-emerald-300'
            }`}
          >
            <div className="text-[11px] font-bold uppercase tracking-wide text-amber-800">
              Por Cobrar (Adeudos)
            </div>
            <div
              className={`text-lg sm:text-xl font-extrabold font-mono tabular-nums mt-1 ${
                incomeSummary.totalDebt > 0 ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {formatSoles(incomeSummary.totalDebt)}
            </div>
          </div>
        </div>

        {/* Segmented Sub-view Switch */}
        <div className="flex items-center gap-1 p-1.5 bg-white border border-slate-200 rounded-2xl shadow-sm self-start xl:self-center shrink-0">
          {(
            [
              { key: 'BOTH', label: 'Ingresos y Egresos' },
              { key: 'INCOME', label: 'Solo Ingresos' },
              { key: 'EXPENSES', label: 'Solo Egresos' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.key}
              type="button"
              onClick={() => setViewMode(mode.key)}
              className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === mode.key
                  ? 'bg-[#0B1F44] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#0B1F44] hover:bg-slate-100'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      {/* Consolidated Admin 3-Branch Strip */}
      {selectedBranch === 'ALL' && branchBreakdown.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {branchBreakdown.map((item) => (
            <div
              key={item.branch}
              className="bg-white border border-slate-200 rounded-2xl px-4 py-3.5 shadow-sm flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-xs font-bold px-2 py-0.5 rounded-md border ${getBranchBadgeClasses(
                    item.branch
                  )}`}
                >
                  {getBranchLabel(item.branch)}
                </span>
                <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                  {item.studentCount} {item.studentCount === 1 ? 'alumno' : 'alumnos'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs pt-1">
                <div>
                  <div className="text-[10px] text-slate-500">Ingresos</div>
                  <div className="font-mono font-bold text-emerald-700 tabular-nums">
                    {formatSoles(item.income)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">Egresos</div>
                  <div className="font-mono font-bold text-rose-700 tabular-nums">
                    {formatSoles(item.expenses)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">Saldo Neto</div>
                  <div
                    className={`font-mono font-bold tabular-nums ${
                      item.net >= 0 ? 'text-[#0B1F44]' : 'text-rose-700'
                    }`}
                  >
                    {formatSoles(item.net)}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Income Table */}
      {(viewMode === 'BOTH' || viewMode === 'INCOME') && (
        <IncomeMatrixTable
          year={year}
          modality={modality}
          selectedBranch={selectedBranch}
          monthIndex={monthIndex}
          days={days}
          students={ledger.students}
          monthIncomeMovements={monthIncomeMovements}
          userRole={userRole}
          onUpdateStudentField={onUpdateStudentField}
          onDeleteStudent={onDeleteStudent}
          onOpenAddStudent={() => setIsAddStudentOpen(true)}
          onOpenImportStudents={() => setIsImportStudentsOpen(true)}
          onOpenRegisterPayment={() => {
            setPaymentPreset(null);
            setIsRegisterPaymentOpen(true);
          }}
          onOpenQuickPaymentForCell={openQuickPaymentForCell}
          onOpenStudentAccount={(stuId) => setAccountStudentId(stuId)}
          onJumpToToday={onJumpToToday}
          jumpToTodaySignal={jumpToTodaySignal}
          focusedDay={focusedDay}
        />
      )}

      {/* Expenses Table */}
      {(viewMode === 'BOTH' || viewMode === 'EXPENSES') && (
        <ExpensesMatrixTable
          year={year}
          modality={modality}
          selectedBranch={selectedBranch}
          monthIndex={monthIndex}
          days={days}
          expenses={ledger.expenses}
          userRole={userRole}
          onUpdateExpenseConcept={onUpdateExpenseConcept}
          onUpdateDailyExpense={onUpdateDailyExpense}
          onDeleteExpense={onDeleteExpense}
          onOpenAddExpense={() => setIsAddExpenseOpen(true)}
          onJumpToToday={onJumpToToday}
          jumpToTodaySignal={jumpToTodaySignal}
          focusedDay={focusedDay}
        />
      )}

      {/* Modals */}
      {canEdit && isAddStudentOpen && (
        <AddStudentModal
          key={createStudentFromPayment ? `pay-${createStudentFromPayment.prefillDni}` : 'add-std'}
          isOpen={isAddStudentOpen}
          monthIndex={monthIndex}
          year={year}
          daysInMonth={daysInMonth}
          selectedBranch={selectedBranch}
          initialDni={createStudentFromPayment?.prefillDni ?? ''}
          returnToPayment={Boolean(createStudentFromPayment)}
          onClose={() => {
            setIsAddStudentOpen(false);
            if (createStudentFromPayment) {
              const savedDate = createStudentFromPayment.dateStr;
              setCreateStudentFromPayment(null);
              setPaymentPreset({ dateStr: savedDate });
              setIsRegisterPaymentOpen(true);
            }
          }}
          onAdd={(payload) => {
            const createdEntry = onAddStudent(payload);
            if (createStudentFromPayment) {
              const savedDate = createStudentFromPayment.dateStr;
              setCreateStudentFromPayment(null);
              setIsAddStudentOpen(false);
              if (createdEntry) {
                setPaymentPreset({
                  studentId: createdEntry.latestDocId,
                  studentOverride: createdEntry,
                  dateStr: savedDate,
                });
                setIsRegisterPaymentOpen(true);
              }
            }
          }}
        />
      )}

      {canEdit && isImportStudentsOpen && (
        <ImportStudentsModal
          isOpen={isImportStudentsOpen}
          activeModality={modality}
          targetYear={year}
          targetMonthIndex={monthIndex}
          selectedBranch={selectedBranch}
          existingStudents={ledger.students}
          yearsData={yearsData}
          onClose={() => setIsImportStudentsOpen(false)}
          onImport={onImportStudents}
        />
      )}

      {canEdit && isAddExpenseOpen && (
        <AddExpenseModal
          isOpen={isAddExpenseOpen}
          monthIndex={monthIndex}
          year={year}
          selectedBranch={selectedBranch}
          onClose={() => setIsAddExpenseOpen(false)}
          onAdd={onAddExpense}
        />
      )}

      {canEdit && isRegisterPaymentOpen && (
        <RegisterPaymentModal
          key={`${paymentPreset?.studentId ?? ''}-${paymentPreset?.studentOverride?.key ?? ''}-${paymentPreset?.dateStr ?? ''}`}
          isOpen={isRegisterPaymentOpen}
          workspaceOwnerId={workspaceOwnerId}
          activeYear={year}
          activeMonthIndex={monthIndex}
          activeModality={modality}
          selectedBranch={selectedBranch}
          allStudentDocs={allStudentDocs}
          allMovements={allMovements}
          initialStudentId={paymentPreset?.studentId}
          initialStudentOverride={paymentPreset?.studentOverride ?? null}
          initialDateStr={paymentPreset?.dateStr}
          onClose={() => {
            setIsRegisterPaymentOpen(false);
            setPaymentPreset(null);
          }}
          onRequestCreateStudent={(prefillDni, currentDateStr) => {
            setIsRegisterPaymentOpen(false);
            setPaymentPreset(null);
            setCreateStudentFromPayment({ prefillDni, dateStr: currentDateStr });
            setIsAddStudentOpen(true);
          }}
          onSaveStudentPhoto={onSaveStudentPhoto}
          onDeleteStudentPhoto={onDeleteStudentPhoto}
          onSavePayment={onSaveQuickPayment}
        />
      )}

      {accountStudent && (
        <StudentAccountModal
          key={accountStudent.id}
          isOpen={Boolean(accountStudent)}
          ownerId={workspaceOwnerId}
          student={accountStudent}
          year={year}
          monthIndex={monthIndex}
          modality={modality}
          daysInMonth={daysInMonth}
          studentMovements={accountStudentMovements}
          userRole={userRole}
          onClose={() => setAccountStudentId(null)}
          onUpdateStudentContact={(dni, phone, categoryShift, guardianName) =>
            onUpdateStudentContact(
              accountStudent.id,
              dni,
              phone,
              categoryShift,
              guardianName
            )
          }
          onSaveStudentPhoto={(photoDraft) =>
            onSaveStudentPhoto({
              targetBranch: sanitizeBranchId(accountStudent.branch),
              dni: accountStudent.dni ?? '',
              docIds: matchingAccountDocIds,
              currentPhotoKey: accountStudent.photoKey ?? '',
              dataUrl: photoDraft.dataUrl,
              sizeBytes: photoDraft.sizeBytes,
            })
          }
          onDeleteStudentPhoto={() =>
            onDeleteStudentPhoto({
              docIds: matchingAccountDocIds,
              currentPhotoKey: accountStudent.photoKey ?? '',
            })
          }
          onUpdateInstallment={(mov, nextAmount, nextReceipt, nextMethod) =>
            onUpdateStudentInstallment(
              accountStudent.id,
              mov,
              nextAmount,
              nextReceipt,
              nextMethod
            )
          }
          onDeleteInstallment={(mov) =>
            onDeleteStudentInstallment(accountStudent.id, mov)
          }
          onAddNewPayment={(stuId) => {
            setPaymentPreset({ studentId: stuId });
            setIsRegisterPaymentOpen(true);
          }}
          onViewEvidence={onViewEvidence}
        />
      )}
    </div>
  );
};

