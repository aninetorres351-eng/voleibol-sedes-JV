import type {
  ExpenseRow,
  MonthIndex,
  MonthLedgerData,
  MonthlySummaryRow,
  StudentPaymentRow,
  YearLedgerData,
} from '../types/club';
import { getDaysInMonth, MONTH_NAMES, roundCurrency } from './calendar';

export function getStudentTotalPaid(student: StudentPaymentRow, daysInMonth: number): number {
  let sum = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const val = student.dailyPayments[d];
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      sum += val;
    }
  }
  return roundCurrency(sum);
}

export function getStudentRawBalance(student: StudentPaymentRow, daysInMonth: number): number {
  const paid = getStudentTotalPaid(student, daysInMonth);
  const pension = Number.isFinite(student.pension) ? student.pension : 0;
  return roundCurrency(pension - paid);
}

export function getStudentDebt(student: StudentPaymentRow, daysInMonth: number): number {
  const raw = getStudentRawBalance(student, daysInMonth);
  return raw > 0 ? raw : 0;
}

export function getStudentCredit(student: StudentPaymentRow, daysInMonth: number): number {
  const raw = getStudentRawBalance(student, daysInMonth);
  return raw < 0 ? Math.abs(raw) : 0;
}

export function getMonthlyIncomeSummary(students: StudentPaymentRow[], daysInMonth: number) {
  const dailyTotals: Record<number, number> = {};
  for (let d = 1; d <= daysInMonth; d++) {
    dailyTotals[d] = 0;
  }

  let totalPensionExpected = 0;
  let totalPaid = 0;
  let totalDebt = 0;

  for (const student of students) {
    const pension = Number.isFinite(student.pension) ? student.pension : 0;
    totalPensionExpected += pension;

    let studentPaid = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const amount = student.dailyPayments[d];
      if (typeof amount === 'number' && Number.isFinite(amount) && amount > 0) {
        dailyTotals[d] = roundCurrency(dailyTotals[d] + amount);
        studentPaid += amount;
      }
    }

    studentPaid = roundCurrency(studentPaid);
    totalPaid += studentPaid;
    const debt = roundCurrency(pension - studentPaid);
    if (debt > 0) {
      totalDebt += debt;
    }
  }

  return {
    totalPensionExpected: roundCurrency(totalPensionExpected),
    totalPaid: roundCurrency(totalPaid),
    totalDebt: roundCurrency(totalDebt),
    dailyTotals,
  };
}

export function getExpenseRowTotal(expense: ExpenseRow, daysInMonth: number): number {
  let sum = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const val = expense.dailyAmounts[d];
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      sum += val;
    }
  }
  return roundCurrency(sum);
}

export function getMonthlyExpenseSummary(expenses: ExpenseRow[], daysInMonth: number) {
  const dailyTotals: Record<number, number> = {};
  for (let d = 1; d <= daysInMonth; d++) {
    dailyTotals[d] = 0;
  }

  let totalExpenses = 0;

  for (const expense of expenses) {
    for (let d = 1; d <= daysInMonth; d++) {
      const amount = expense.dailyAmounts[d];
      if (typeof amount === 'number' && Number.isFinite(amount) && amount > 0) {
        dailyTotals[d] = roundCurrency(dailyTotals[d] + amount);
        totalExpenses += amount;
      }
    }
  }

  return {
    totalExpenses: roundCurrency(totalExpenses),
    dailyTotals,
  };
}

export function createEmptyMonthLedger(): MonthLedgerData {
  return {
    students: [],
    expenses: [],
  };
}

export function createEmptyYearLedger(): YearLedgerData {
  const yearData: YearLedgerData = {};
  for (let m = 0; m < 12; m++) {
    yearData[m] = createEmptyMonthLedger();
  }
  return yearData;
}

export function getAnnualSummary(yearData: YearLedgerData | undefined, year: number): {
  rows: MonthlySummaryRow[];
  totalExpected: number;
  totalIncome: number;
  totalDebt: number;
  totalExpenses: number;
  totalNetBalance: number;
} {
  const rows: MonthlySummaryRow[] = [];
  let cumulative = 0;
  let totalExpected = 0;
  let totalIncome = 0;
  let totalDebt = 0;
  let totalExpenses = 0;

  for (let m = 0; m < 12; m++) {
    const monthIndex = m as MonthIndex;
    const daysInMonth = getDaysInMonth(year, monthIndex);
    const ledger = yearData?.[m] ?? createEmptyMonthLedger();
    const incomeSummary = getMonthlyIncomeSummary(ledger.students, daysInMonth);
    const expenseSummary = getMonthlyExpenseSummary(ledger.expenses, daysInMonth);
    const netBalance = roundCurrency(incomeSummary.totalPaid - expenseSummary.totalExpenses);
    cumulative = roundCurrency(cumulative + netBalance);

    totalExpected = roundCurrency(totalExpected + incomeSummary.totalPensionExpected);
    totalIncome = roundCurrency(totalIncome + incomeSummary.totalPaid);
    totalDebt = roundCurrency(totalDebt + incomeSummary.totalDebt);
    totalExpenses = roundCurrency(totalExpenses + expenseSummary.totalExpenses);

    rows.push({
      monthIndex,
      monthName: MONTH_NAMES[monthIndex],
      daysInMonth,
      studentCount: ledger.students.length,
      totalExpected: incomeSummary.totalPensionExpected,
      totalIncome: incomeSummary.totalPaid,
      totalDebt: incomeSummary.totalDebt,
      totalExpenses: expenseSummary.totalExpenses,
      netBalance,
      cumulativeBalance: cumulative,
    });
  }

  return {
    rows,
    totalExpected,
    totalIncome,
    totalDebt,
    totalExpenses,
    totalNetBalance: roundCurrency(totalIncome - totalExpenses),
  };
}
