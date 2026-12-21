import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarCheck, Plus, Receipt, Search, Trash2 } from 'lucide-react';
import type {
  BranchFilter,
  DayColumnInfo,
  ExpenseRow,
  Modality,
  MonthIndex,
  UserRole,
} from '../types/club';
import { formatCompactNumber, formatSoles, MONTH_NAMES, roundCurrency } from '../utils/calendar';
import {
  getBranchBadgeClasses,
  getBranchFilterLabel,
  getBranchLogo,
  getBranchShortLabel,
} from '../utils/branches';
import { getExpenseRowTotal, getMonthlyExpenseSummary } from '../utils/calculations';
import { InlineCommitInput } from './InlineCommitInput';

interface ExpensesMatrixTableProps {
  year: number;
  modality: Modality;
  selectedBranch: BranchFilter;
  monthIndex: MonthIndex;
  days: DayColumnInfo[];
  expenses: ExpenseRow[];
  userRole: UserRole;
  onUpdateExpenseConcept: (expenseId: string, concept: string) => void;
  onUpdateDailyExpense: (expenseId: string, day: number, amount: number) => void;
  onDeleteExpense: (expenseId: string) => void;
  onOpenAddExpense: () => void;
  onJumpToToday: () => void;
  jumpToTodaySignal: number;
  focusedDay?: number | null;
}

export const ExpensesMatrixTable: React.FC<ExpensesMatrixTableProps> = ({
  year,
  modality,
  selectedBranch,
  monthIndex,
  days,
  expenses,
  userRole,
  onUpdateExpenseConcept,
  onUpdateDailyExpense,
  onDeleteExpense,
  onOpenAddExpense,
  onJumpToToday,
  jumpToTodaySignal,
  focusedDay = null,
}) => {
  const canEdit = userRole !== 'SOLO_VISTA';
  const canDelete = userRole === 'ADMINISTRADOR';
  const branchLogo = getBranchLogo(selectedBranch);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingCell, setEditingCell] = useState<{
    expenseId: string;
    day: number;
  } | null>(null);
  const [cellDraft, setCellDraft] = useState('');

  const daysInMonth = days.length;

  const now = new Date();
  const todayYear = now.getFullYear();
  const todayMonth = now.getMonth();
  const todayDay = now.getDate();
  const isCurrentMonthYear = year === todayYear && monthIndex === todayMonth;

  useEffect(() => {
    if (jumpToTodaySignal === 0) return;
    const targetDay =
      focusedDay && focusedDay >= 1 && focusedDay <= daysInMonth
        ? focusedDay
        : isCurrentMonthYear
        ? todayDay
        : null;
    if (!targetDay) return;
    const container = scrollContainerRef.current;
    if (!container) return;
    const targetHeader = container.querySelector<HTMLElement>(
      `th[data-day="${targetDay}"]`
    );
    if (!targetHeader) return;

    const stickyLeftOffset = 324;
    const availableWidth = Math.max(container.clientWidth - stickyLeftOffset - 116, 120);
    const targetLeft =
      targetHeader.offsetLeft -
      stickyLeftOffset -
      availableWidth / 2 +
      targetHeader.offsetWidth / 2;

    container.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: 'smooth',
    });
  }, [jumpToTodaySignal, isCurrentMonthYear, todayDay, focusedDay, daysInMonth]);

  const summary = useMemo(
    () => getMonthlyExpenseSummary(expenses, daysInMonth),
    [expenses, daysInMonth]
  );

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return expenses;
    return expenses.filter((e) => e.concept.toLowerCase().includes(q));
  }, [expenses, searchQuery]);

  const startEditingCell = (expense: ExpenseRow, day: number) => {
    const current = expense.dailyAmounts[day];
    setEditingCell({ expenseId: expense.id, day });
    setCellDraft(current && current > 0 ? String(current) : '');
  };

  const commitCell = (expenseId: string, day: number, nextMove?: 'right' | 'down') => {
    const cleaned = cellDraft.replace(',', '.').trim();
    const parsed = cleaned === '' ? 0 : parseFloat(cleaned);
    const safeAmount = Number.isFinite(parsed) && parsed >= 0 ? roundCurrency(parsed) : 0;
    onUpdateDailyExpense(expenseId, day, safeAmount);

    if (nextMove === 'right' && day < daysInMonth) {
      const target = expenses.find((e) => e.id === expenseId);
      if (target) {
        const nextVal = target.dailyAmounts[day + 1];
        setEditingCell({ expenseId, day: day + 1 });
        setCellDraft(nextVal && nextVal > 0 ? String(nextVal) : '');
        return;
      }
    } else if (nextMove === 'down') {
      const idx = filteredExpenses.findIndex((e) => e.id === expenseId);
      if (idx >= 0 && idx + 1 < filteredExpenses.length) {
        const nextRow = filteredExpenses[idx + 1];
        const nextVal = nextRow.dailyAmounts[day];
        setEditingCell({ expenseId: nextRow.id, day });
        setCellDraft(nextVal && nextVal > 0 ? String(nextVal) : '');
        return;
      }
    }

    setEditingCell(null);
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#E03A24]/[0.05] via-rose-50/40 to-white">
        <div className="flex items-center gap-2.5 min-w-0">
          {branchLogo && (
            <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 p-0.5 flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
              <img
                src={branchLogo}
                alt={`Escudo ${getBranchFilterLabel(selectedBranch)}`}
                className="w-full h-full object-contain"
              />
            </div>
          )}
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-[#0B1F44] tracking-tight">
              EGRESOS MES DE {MONTH_NAMES[monthIndex]} ({modality} · {getBranchFilterLabel(selectedBranch)} · {year})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Registro diario de gastos operativos, alquileres, materiales y arbitrajes
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar concepto..."
              className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1F44] w-44 sm:w-52"
            />
          </div>

          <button
            type="button"
            onClick={onJumpToToday}
            title={`Ir al día de hoy (${todayDay}/${todayMonth + 1}/${todayYear})`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0B1F44] bg-blue-50 border border-blue-300 rounded-lg hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CalendarCheck className="w-3.5 h-3.5 text-[#0B1F44]" />
            Ir a Hoy
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={onOpenAddExpense}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-[#E03A24] hover:bg-[#c8301c] rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Registrar Egreso
            </button>
          )}
        </div>
      </div>

      {expenses.length === 0 ? (
        <div className="px-6 py-10 text-center">
          <div className="w-11 h-11 rounded-xl bg-rose-50 text-[#E03A24] flex items-center justify-center mx-auto mb-3">
            <Receipt className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-bold text-[#0B1F44]">
            No hay egresos registrados en {MONTH_NAMES[monthIndex]} {year}
          </h3>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            {canEdit
              ? 'Registra gastos del club como alquiler de losa, hidratación, compra de balones o arbitrajes.'
              : 'No hay egresos registrados en este mes.'}
          </p>
          {canEdit && (
            <button
              type="button"
              onClick={onOpenAddExpense}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#E03A24] hover:bg-[#c8301c] rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Registrar Primer Egreso
            </button>
          )}
        </div>
      ) : (
        <div ref={scrollContainerRef} className="overflow-x-auto ledger-scroll">
          <table className="w-full border-collapse text-xs">
            <thead>
              {/* Row 1: Weekday Names */}
              <tr className="bg-[#0B1F44] text-white border-b border-blue-900/60">
                <th
                  rowSpan={2}
                  className="sticky left-0 z-20 bg-[#0B1F44] text-white border-r border-blue-900/60 px-2 py-2 text-center font-bold w-11 min-w-[44px]"
                >
                  ITEM
                </th>
                <th
                  rowSpan={2}
                  className="sticky left-[44px] z-20 bg-[#0B1F44] text-white border-r border-blue-800 px-3 py-2 text-left font-bold w-80 min-w-[280px]"
                >
                  CONCEPTO / DESCRIPCIÓN DEL GASTO
                </th>

                {days.map((d) => {
                  const isToday = isCurrentMonthYear && d.day === todayDay;
                  const isFocused = !isToday && focusedDay === d.day;
                  return (
                    <th
                      key={`exp-wd-${d.day}`}
                      data-day={d.day}
                      title={`${isToday ? 'HOY · ' : isFocused ? 'FECHA SELECCIONADA · ' : ''}${d.weekdayFull} ${d.day} de ${MONTH_NAMES[monthIndex]}`}
                      className={`px-1 py-1 text-center font-semibold text-[10px] tracking-tight min-w-[54px] ${
                        isToday
                          ? 'bg-[#E03A24] text-white border-x-2 border-t-2 border-[#E03A24]'
                          : isFocused
                          ? 'bg-sky-600 text-white border-x-2 border-t-2 border-sky-600'
                          : d.isWeekend
                          ? 'border-r border-blue-900/50 bg-[#152e5f] text-rose-200'
                          : 'border-r border-blue-900/50 bg-[#0B1F44] text-blue-100'
                      }`}
                    >
                      {isToday ? (
                        <span className="inline-flex flex-col items-center leading-tight">
                          <span className="text-[9px] font-extrabold text-white tracking-wider">
                            HOY
                          </span>
                          <span>{d.weekdayShort}</span>
                        </span>
                      ) : (
                        d.weekdayShort
                      )}
                    </th>
                  );
                })}

                <th
                  rowSpan={2}
                  className="sticky right-0 z-20 bg-rose-900 text-white border-l border-blue-800 px-3 py-2 text-right font-bold w-28 min-w-[116px]"
                >
                  TOTAL
                </th>
              </tr>

              {/* Row 2: Day Numbers */}
              <tr className="bg-slate-50 text-slate-800 border-b border-slate-300">
                {days.map((d) => {
                  const isToday = isCurrentMonthYear && d.day === todayDay;
                  const isFocused = !isToday && focusedDay === d.day;
                  return (
                    <th
                      key={`exp-dn-${d.day}`}
                      title={`${isToday ? 'HOY · ' : isFocused ? 'FECHA SELECCIONADA · ' : ''}${d.weekdayFull} ${d.day}`}
                      className={`px-1 py-1 text-center font-mono font-bold text-xs tabular-nums ${
                        isToday
                          ? 'bg-[#E03A24] text-white border-x-2 border-[#E03A24]'
                          : isFocused
                          ? 'bg-sky-600 text-white border-x-2 border-sky-600'
                          : d.isWeekend
                          ? 'border-r border-slate-200 bg-rose-100 text-rose-950'
                          : 'border-r border-slate-200 bg-slate-50 text-[#0B1F44]'
                      }`}
                    >
                      {d.day}
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200">
              {filteredExpenses.length === 0 ? (
                <tr>
                  <td
                    colSpan={3 + daysInMonth}
                    className="px-4 py-8 text-center text-xs text-slate-500"
                  >
                    Ningún egreso coincide con la búsqueda.
                  </td>
                </tr>
              ) : (
                filteredExpenses.map((expense, rowIdx) => {
                  const originalIdx = expenses.findIndex((e) => e.id === expense.id);
                  const itemNumber = originalIdx >= 0 ? originalIdx + 1 : rowIdx + 1;
                  const rowTotal = getExpenseRowTotal(expense, daysInMonth);
                  const isEven = rowIdx % 2 === 1;
                  const rowBg = isEven ? 'bg-slate-50' : 'bg-white';

                  return (
                    <tr
                      key={expense.id}
                      className={`${rowBg} hover:bg-rose-50/40 transition-colors group`}
                    >
                      {/* ITEM */}
                      <td
                        className={`sticky left-0 z-10 ${rowBg} group-hover:bg-rose-50/90 border-r border-slate-200 px-2 py-1.5 text-center font-mono text-slate-500 tabular-nums`}
                      >
                        {itemNumber}
                      </td>

                      {/* CONCEPTO */}
                      <td
                        className={`sticky left-[44px] z-10 ${rowBg} group-hover:bg-rose-50/90 border-r border-slate-300 p-0`}
                      >
                        <div className="flex items-center">
                          {canEdit ? (
                            <InlineCommitInput
                              value={expense.concept}
                              allowEmpty={false}
                              maxLength={200}
                              onCommit={(val) =>
                                onUpdateExpenseConcept(expense.id, val)
                              }
                              ariaLabel="Concepto del gasto"
                              className="w-full min-w-0 px-3 py-2 bg-transparent font-medium text-slate-900 focus:bg-white focus:outline-2 focus:outline-rose-700 focus:outline-offset-[-2px] truncate"
                            />
                          ) : (
                            <span className="w-full min-w-0 px-3 py-2 font-medium text-slate-900 truncate">
                              {expense.concept}
                            </span>
                          )}
                          {selectedBranch === 'ALL' && expense.branch && (
                            <span
                              title={getBranchShortLabel(expense.branch)}
                              className={`text-[9px] font-bold px-1.5 py-0.5 rounded border shrink-0 mr-1 ${getBranchBadgeClasses(
                                expense.branch
                              )}`}
                            >
                              {getBranchShortLabel(expense.branch)}
                            </span>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => onDeleteExpense(expense.id)}
                              title={`Eliminar gasto: ${expense.concept}`}
                              className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1.5 mr-1 text-slate-400 hover:text-rose-600 rounded transition-opacity cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>

                      {/* DAILY AMOUNTS */}
                      {days.map((d) => {
                        const val = expense.dailyAmounts[d.day] || 0;
                        const isToday = isCurrentMonthYear && d.day === todayDay;
                        const isFocused = !isToday && focusedDay === d.day;
                        const isEditing =
                          canEdit &&
                          editingCell?.expenseId === expense.id &&
                          editingCell?.day === d.day;

                        return (
                          <td
                            key={`exp-cell-${expense.id}-${d.day}`}
                            className={`p-0 text-right ${
                              isToday
                                ? 'border-x-2 border-blue-500 bg-amber-50/75'
                                : isFocused
                                ? 'border-x-2 border-sky-500 bg-sky-50/80'
                                : d.isWeekend
                                ? isEven
                                  ? 'border-r border-slate-200 bg-rose-50/90'
                                  : 'border-r border-slate-200 bg-rose-50/70'
                                : 'border-r border-slate-200'
                            }`}
                          >
                            {isEditing ? (
                              <input
                                type="number"
                                step="any"
                                min="0"
                                autoFocus
                                value={cellDraft}
                                onChange={(e) => setCellDraft(e.target.value)}
                                onBlur={() => commitCell(expense.id, d.day)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    commitCell(expense.id, d.day, 'down');
                                  } else if (e.key === 'Tab') {
                                    e.preventDefault();
                                    commitCell(expense.id, d.day, 'right');
                                  } else if (e.key === 'Escape') {
                                    setEditingCell(null);
                                  }
                                }}
                                placeholder="0.00"
                                className="w-full h-8 px-1 text-right font-mono text-xs font-semibold text-rose-950 bg-rose-50 outline-2 outline-rose-700 outline-offset-[-2px] no-spinner tabular-nums"
                              />
                            ) : canEdit ? (
                              <button
                                type="button"
                                onClick={() => startEditingCell(expense, d.day)}
                                title={`${expense.concept} · ${d.weekdayFull} ${d.day}: ${
                                  val > 0 ? formatSoles(val) : 'Sin gasto (clic para ingresar)'
                                }`}
                                className={`w-full h-8 px-1.5 text-right font-mono text-xs tabular-nums transition-colors cursor-pointer ${
                                  val > 0
                                    ? 'font-semibold text-rose-800 hover:bg-rose-100/70'
                                    : 'text-slate-300 hover:bg-rose-100/50 hover:text-slate-600'
                                }`}
                              >
                                {val > 0 ? formatCompactNumber(val) : '·'}
                              </button>
                            ) : (
                              <div
                                className={`w-full h-8 px-1.5 flex items-center justify-end font-mono text-xs tabular-nums ${
                                  val > 0 ? 'font-semibold text-rose-800' : 'text-slate-300'
                                }`}
                              >
                                {val > 0 ? formatCompactNumber(val) : '·'}
                              </div>
                            )}
                          </td>
                        );
                      })}

                      {/* TOTAL */}
                      <td
                        className={`sticky right-0 z-10 ${
                          isEven ? 'bg-slate-100' : 'bg-slate-50'
                        } group-hover:bg-rose-50 border-l border-slate-300 px-3 py-1.5 text-right font-mono font-bold text-rose-900 tabular-nums`}
                      >
                        {formatSoles(rowTotal)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>

            {/* Footer: EGRESOS DIARIOS */}
            <tfoot>
              <tr className="bg-[#0B1F44] text-white font-semibold border-t-2 border-blue-900">
                <td
                  colSpan={2}
                  className="sticky left-0 z-20 bg-[#0B1F44] border-r border-blue-900/70 px-3 py-2.5 text-left text-xs font-bold tracking-wide"
                >
                  EGRESOS DIARIOS ({expenses.length}{' '}
                  {expenses.length === 1 ? 'concepto' : 'conceptos'})
                </td>

                {days.map((d) => {
                  const dayTotal = summary.dailyTotals[d.day] || 0;
                  const isToday = isCurrentMonthYear && d.day === todayDay;
                  return (
                    <td
                      key={`tot-exp-${d.day}`}
                      className={`px-1 py-2.5 text-right font-mono text-[11px] tabular-nums ${
                        isToday
                          ? 'border-x-2 border-b-2 border-[#E03A24] bg-[#162d59]'
                          : d.isWeekend
                          ? 'border-r border-blue-900/60 bg-rose-950/60'
                          : 'border-r border-blue-900/60 bg-[#0B1F44]'
                      } ${dayTotal > 0 ? 'text-rose-300 font-bold' : 'text-blue-300/60'}`}
                    >
                      {dayTotal > 0 ? formatCompactNumber(dayTotal) : '0'}
                    </td>
                  );
                })}

                <td className="sticky right-0 z-20 bg-rose-700 border-l border-rose-500 px-3 py-2.5 text-right font-mono text-xs font-bold tabular-nums text-white">
                  {formatSoles(summary.totalExpenses)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
};
