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
  year: number;
  modality: Modality;
  selectedBranch: BranchFilter;
  monthIndex: MonthIndex;
  ledger: MonthLedgerData;
  yearsData: Record<number, YearLedgerData>;
  monthIncomeMovements: MovementRecord[];
  userRole: UserRole;
  onUpdateStudentField: (
    studentId: string,
    field: 'boleta' | 'fullName' | 'pension',
    value: string | number
  ) => void;
  onDeleteStudent: (studentId: string) => void;
  onAddStudent: (payload: {
    targetBranch: BranchId;
    boleta: string;
    fullName: string;
    pension: number;
    initialYear?: number;
    initialMonthIndex?: MonthIndex;
    initialDay?: number;
    initialAmount?: number;
    initialReceiptNumber?: string;
    initialPaymentMethod?: PaymentMethod;
    initialEvidence?: EvidenceDraft;
  }) => void;
  onImportStudents: (
    students: Array<{ fullName: string; pension: number }>,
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
}

type SectionViewMode = 'BOTH' | 'INCOME' | 'EXPENSES';

export const MonthlyView: React.FC<MonthlyViewProps> = ({
  year,
  modality,
  selectedBranch,
  monthIndex,
  ledger,
  yearsData,
  monthIncomeMovements,
  userRole,
  onUpdateStudentField,
  onDeleteStudent,
  onAddStudent,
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
}) => {
  const canEdit = userRole !== 'SOLO_VISTA';
  const [viewMode, setViewMode] = useState<SectionViewMode>('BOTH');
  const [isAddStudentOpen, setIsAddStudentOpen] = useState(false);
  const [isImportStudentsOpen, setIsImportStudentsOpen] = useState(false);
  const [isAddExpenseOpen, setIsAddExpenseOpen] = useState(false);
  const [isRegisterPaymentOpen, setIsRegisterPaymentOpen] = useState(false);
  const [paymentPreset, setPaymentPreset] = useState<{
    studentId?: string;
    dateStr?: string;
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
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl px-5 py-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-8 flex-1">
          <div>
            <div className="text-xs font-medium text-slate-500">
              Ingresos ({MONTH_NAMES[monthIndex]})
            </div>
            <div className="text-lg sm:text-xl font-bold font-mono text-emerald-700 tabular-nums mt-0.5">
              {formatSoles(incomeSummary.totalPaid)}
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-500">Egresos del Mes</div>
            <div className="text-lg sm:text-xl font-bold font-mono text-rose-700 tabular-nums mt-0.5">
              {formatSoles(expenseSummary.totalExpenses)}
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-500">
              Saldo Neto del Mes
            </div>
            <div
              className={`text-lg sm:text-xl font-bold font-mono tabular-nums mt-0.5 ${
                netBalance >= 0 ? 'text-blue-900' : 'text-rose-700'
              }`}
            >
              {formatSoles(netBalance)}
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-500">
              Por Cobrar (Adeudos)
            </div>
            <div
              className={`text-lg sm:text-xl font-bold font-mono tabular-nums mt-0.5 ${
                incomeSummary.totalDebt > 0 ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {formatSoles(incomeSummary.totalDebt)}
            </div>
          </div>
        </div>

        {/* Segmented Sub-view Switch */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg self-start lg:self-center shrink-0">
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
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === mode.key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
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
              className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-col gap-2"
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
                      item.net >= 0 ? 'text-blue-900' : 'text-rose-700'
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
        />
      )}

      {/* Modals */}
      {canEdit && isAddStudentOpen && (
        <AddStudentModal
          isOpen={isAddStudentOpen}
          monthIndex={monthIndex}
          year={year}
          daysInMonth={daysInMonth}
          selectedBranch={selectedBranch}
          onClose={() => setIsAddStudentOpen(false)}
          onAdd={onAddStudent}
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
          isOpen={isRegisterPaymentOpen}
          activeYear={year}
          activeMonthIndex={monthIndex}
          selectedBranch={selectedBranch}
          yearsData={yearsData}
          initialStudentId={paymentPreset?.studentId}
          initialDateStr={paymentPreset?.dateStr}
          onClose={() => {
            setIsRegisterPaymentOpen(false);
            setPaymentPreset(null);
          }}
          onSavePayment={onSaveQuickPayment}
        />
      )}

      {accountStudent && (
        <StudentAccountModal
          isOpen={Boolean(accountStudent)}
          student={accountStudent}
          year={year}
          monthIndex={monthIndex}
          modality={modality}
          daysInMonth={daysInMonth}
          studentMovements={accountStudentMovements}
          userRole={userRole}
          onClose={() => setAccountStudentId(null)}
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

