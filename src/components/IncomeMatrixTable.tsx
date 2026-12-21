import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarCheck,
  CheckCircle2,
  AlertCircle,
  Copy,
  Eye,
  Plus,
  ReceiptText,
  Search,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  BranchFilter,
  DayColumnInfo,
  Modality,
  MonthIndex,
  MovementRecord,
  StudentPaymentRow,
  UserRole,
} from '../types/club';
import { formatCompactNumber, formatSoles, MONTH_NAMES, roundCurrency } from '../utils/calendar';
import {
  getBranchBadgeClasses,
  getBranchFilterLabel,
  getBranchLogo,
  getBranchShortLabel,
} from '../utils/branches';
import {
  getMonthlyIncomeSummary,
  getStudentCredit,
  getStudentDebt,
  getStudentTotalPaid,
} from '../utils/calculations';
import { InlineCommitInput } from './InlineCommitInput';

interface IncomeMatrixTableProps {
  year: number;
  modality: Modality;
  selectedBranch: BranchFilter;
  monthIndex: MonthIndex;
  days: DayColumnInfo[];
  students: StudentPaymentRow[];
  monthIncomeMovements: MovementRecord[];
  userRole: UserRole;
  onUpdateStudentField: (
    studentId: string,
    field: 'boleta' | 'fullName' | 'pension',
    value: string | number
  ) => void;
  onDeleteStudent: (studentId: string) => void;
  onOpenAddStudent: () => void;
  onOpenImportStudents: () => void;
  onOpenRegisterPayment: () => void;
  onOpenQuickPaymentForCell: (studentId: string, day: number) => void;
  onOpenStudentAccount: (studentId: string) => void;
  onJumpToToday: () => void;
  jumpToTodaySignal: number;
  focusedDay?: number | null;
}

type StatusFilter = 'ALL' | 'DEBT' | 'PAID';

export const IncomeMatrixTable: React.FC<IncomeMatrixTableProps> = ({
  year,
  modality,
  selectedBranch,
  monthIndex,
  days,
  students,
  monthIncomeMovements,
  userRole,
  onUpdateStudentField,
  onDeleteStudent,
  onOpenAddStudent,
  onOpenImportStudents,
  onOpenRegisterPayment,
  onOpenQuickPaymentForCell,
  onOpenStudentAccount,
  onJumpToToday,
  jumpToTodaySignal,
  focusedDay = null,
}) => {
  const canEdit = userRole !== 'SOLO_VISTA';
  const canDelete = userRole === 'ADMINISTRADOR';
  const branchLogo = getBranchLogo(selectedBranch);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');

  // Inline editing state for pension cell
  const [editingPensionId, setEditingPensionId] = useState<string | null>(null);
  const [pensionDraft, setPensionDraft] = useState('');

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

    // Sticky left columns take 764px (ITEM..RESTA/ADEUDA); center target column in the visible scrollable window
    const stickyLeftOffset = 764;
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
    () => getMonthlyIncomeSummary(students, daysInMonth),
    [students, daysInMonth]
  );

  // Map studentId -> chronological movements & receipt numbers for this month
  const studentMovementsMap = useMemo(() => {
    const map = new Map<string, MovementRecord[]>();
    for (const s of students) {
      const normalized = s.fullName.trim().toLowerCase();
      const matched = monthIncomeMovements.filter(
        (m) =>
          (m.studentId && m.studentId === s.id) ||
          m.subject.trim().toLowerCase() === normalized
      );
      map.set(s.id, matched);
    }
    return map;
  }, [students, monthIncomeMovements]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      const movs = studentMovementsMap.get(s.id) ?? [];
      const receiptHit = movs.some((m) =>
        (m.receiptNumber ?? '').toLowerCase().includes(q)
      );
      const matchesQuery =
        !q ||
        s.fullName.toLowerCase().includes(q) ||
        (s.dni ?? '').toLowerCase().includes(q) ||
        (s.phone ?? '').toLowerCase().includes(q) ||
        s.boleta.toLowerCase().includes(q) ||
        receiptHit;
      if (!matchesQuery) return false;

      if (statusFilter === 'DEBT') {
        return getStudentDebt(s, daysInMonth) > 0;
      }
      if (statusFilter === 'PAID') {
        return getStudentDebt(s, daysInMonth) === 0;
      }
      return true;
    });
  }, [students, studentMovementsMap, searchQuery, statusFilter, daysInMonth]);

  const startEditingPension = (student: StudentPaymentRow) => {
    setEditingPensionId(student.id);
    setPensionDraft(student.pension > 0 ? String(student.pension) : '');
  };

  const commitPension = (studentId: string) => {
    const cleaned = pensionDraft.replace(',', '.').trim();
    const parsed = cleaned === '' ? 0 : parseFloat(cleaned);
    const safeAmount = Number.isFinite(parsed) && parsed >= 0 ? roundCurrency(parsed) : 0;
    onUpdateStudentField(studentId, 'pension', safeAmount);
    setEditingPensionId(null);
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
      {/* Section Header & Controls */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#0B1F44]/[0.04] via-slate-50 to-white">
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
              INGRESOS - COBROS DE PENSIONES ({modality} · {getBranchFilterLabel(selectedBranch)} · {MONTH_NAMES[monthIndex]} {year})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {canEdit
                ? 'Haz clic en una celda de día para cobrar con N° de Boleta, o en Boletas / Detalle para ver el historial del alumno'
                : 'Modo Solo Vista · Haz clic en Boletas / Detalle para consultar el estado de cuenta del alumno'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Search Input */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar alumno, DNI o boleta..."
              className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1F44] w-48 sm:w-56"
            />
          </div>

          {/* Segmented Filter */}
          <div className="flex items-center gap-0.5 p-0.5 bg-slate-200/80 rounded-lg">
            {(
              [
                { key: 'ALL', label: 'Todos' },
                { key: 'DEBT', label: 'Con deuda' },
                { key: 'PAID', label: 'Al día' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setStatusFilter(opt.key)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === opt.key
                    ? 'bg-[#0B1F44] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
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
            <>
              <button
                type="button"
                onClick={onOpenImportStudents}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-slate-500" />
                Importar de mes anterior
              </button>

              <button
                type="button"
                onClick={onOpenAddStudent}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-[#E03A24] hover:bg-[#c8301c] rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar Alumno
              </button>

              <button
                type="button"
                onClick={onOpenRegisterPayment}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Wallet className="w-3.5 h-3.5" />
                + Registrar Pago
              </button>
            </>
          )}
        </div>
      </div>

      {/* Matrix Content or Empty State */}
      {students.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#0B1F44] flex items-center justify-center mx-auto mb-3">
            <Users className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-bold text-[#0B1F44]">
            No hay alumnos registrados en {MONTH_NAMES[monthIndex]} {year}
          </h3>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            {canEdit
              ? 'Agrega alumnos manualmente o importa la lista de alumnos y pensiones desde un mes anterior para iniciar el control diario.'
              : 'No hay alumnos registrados en este mes.'}
          </p>
          {canEdit && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onOpenAddStudent}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#E03A24] hover:bg-[#c8301c] rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar Primer Alumno
              </button>
              <button
                type="button"
                onClick={onOpenImportStudents}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Importar de otro mes
              </button>
            </div>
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
                  className="sticky left-0 z-20 bg-[#0B1F44] text-white border-r border-blue-900/60 px-2 py-2 text-center font-bold w-[44px] min-w-[44px] max-w-[44px]"
                >
                  ITEM
                </th>
                <th
                  rowSpan={2}
                  className="sticky left-[44px] z-20 bg-[#0B1F44] text-white border-r border-blue-900/60 px-2.5 py-2 text-left font-bold w-[144px] min-w-[144px] max-w-[144px]"
                >
                  BOLETAS / DETALLE
                </th>
                <th
                  rowSpan={2}
                  className="sticky left-[188px] z-20 bg-[#0B1F44] text-white border-r border-blue-900/60 px-3 py-2 text-left font-bold w-[220px] min-w-[220px] max-w-[220px]"
                >
                  NOMBRE Y APELLIDO
                </th>
                <th
                  rowSpan={2}
                  className="sticky left-[408px] z-20 bg-[#0B1F44] text-white border-r border-blue-900/60 px-2.5 py-2 text-right font-bold w-[104px] min-w-[104px] max-w-[104px] whitespace-nowrap"
                >
                  PENSIÓN (S/)
                </th>
                <th
                  rowSpan={2}
                  className="sticky left-[512px] z-20 bg-[#0B1F44] border-r border-blue-900/60 px-2.5 py-2 text-right font-bold text-emerald-300 w-[112px] min-w-[112px] max-w-[112px] whitespace-nowrap"
                >
                  PAGADO (S/)
                </th>
                <th
                  rowSpan={2}
                  className="sticky left-[624px] z-20 bg-[#0B1F44] text-amber-200 border-r-2 border-blue-800 shadow-[2px_0_5px_-2px_rgba(11,31,68,0.28)] px-2.5 py-2 text-right font-bold w-[140px] min-w-[140px] max-w-[140px] whitespace-nowrap"
                >
                  RESTA / ADEUDA (S/)
                </th>

                {days.map((d) => {
                  const isToday = isCurrentMonthYear && d.day === todayDay;
                  const isFocused = !isToday && focusedDay === d.day;
                  return (
                    <th
                      key={`wd-${d.day}`}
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
                  className="sticky right-0 z-20 bg-[#0B1F44] text-white border-l border-blue-800 px-3 py-2 text-right font-bold w-28 min-w-[116px]"
                >
                  TOTAL PAGADO
                </th>
              </tr>

              {/* Row 2: Day Numbers */}
              <tr className="bg-slate-50 text-slate-800 border-b border-slate-300">
                {days.map((d) => {
                  const isToday = isCurrentMonthYear && d.day === todayDay;
                  const isFocused = !isToday && focusedDay === d.day;
                  return (
                    <th
                      key={`dn-${d.day}`}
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
              {filteredStudents.length === 0 ? (
                <tr>
                  <td
                    colSpan={7 + daysInMonth}
                    className="px-4 py-8 text-center text-xs text-slate-500"
                  >
                    Ningún alumno coincide con el filtro actual.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((student, rowIdx) => {
                  const originalIndex = students.findIndex((s) => s.id === student.id);
                  const itemNumber = originalIndex >= 0 ? originalIndex + 1 : rowIdx + 1;
                  const totalPaid = getStudentTotalPaid(student, daysInMonth);
                  const debt = getStudentDebt(student, daysInMonth);
                  const credit = getStudentCredit(student, daysInMonth);
                  const isEven = rowIdx % 2 === 1;
                  const rowBg = isEven ? 'bg-slate-50' : 'bg-white';

                  const movs = studentMovementsMap.get(student.id) ?? [];
                  const receiptList = movs
                    .map((m) => (m.receiptNumber ?? '').trim())
                    .filter((r) => r.length > 0);
                  const latestReceipt = receiptList[0] || student.boleta;
                  const extraReceiptsCount = Math.max(0, receiptList.length - 1);

                  return (
                    <tr
                      key={student.id}
                      className={`${rowBg} hover:bg-blue-50/50 transition-colors group`}
                    >
                      {/* ITEM */}
                      <td
                        className={`sticky left-0 z-10 w-[44px] min-w-[44px] max-w-[44px] ${rowBg} group-hover:bg-blue-50 border-r border-slate-200 px-2 py-1.5 text-center font-mono text-slate-500 tabular-nums`}
                      >
                        {itemNumber}
                      </td>

                      {/* BOLETAS / DETALLE */}
                      <td
                        className={`sticky left-[44px] z-10 w-[144px] min-w-[144px] max-w-[144px] ${rowBg} group-hover:bg-blue-50 border-r border-slate-200 px-1.5 py-1`}
                      >
                        <button
                          type="button"
                          onClick={() => onOpenStudentAccount(student.id)}
                          title={
                            receiptList.length > 0
                              ? `Boletas registradas: ${receiptList.join(', ')} (clic para abrir cuenta)`
                              : 'Clic para abrir Estado de Cuenta y Boletas del Alumno'
                          }
                          className="w-full px-2 py-1 rounded-md text-left flex items-center justify-between gap-1.5 hover:bg-blue-100/80 transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-1.5 min-w-0">
                            <ReceiptText className="w-3.5 h-3.5 text-blue-800 shrink-0" />
                            {latestReceipt ? (
                              <span className="font-mono text-[11px] font-semibold text-blue-950 truncate">
                                {latestReceipt}
                              </span>
                            ) : movs.length > 0 || totalPaid > 0 ? (
                              <span className="text-[11px] font-medium text-slate-700 truncate">
                                {movs.length > 0 ? `${movs.length} abono(s)` : 'Ver detalle'}
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400 truncate">
                                Ver detalle
                              </span>
                            )}
                          </span>
                          {extraReceiptsCount > 0 && (
                            <span className="text-[10px] font-mono font-bold text-blue-800 bg-blue-100 px-1 rounded shrink-0">
                              +{extraReceiptsCount}
                            </span>
                          )}
                        </button>
                      </td>

                      {/* NOMBRE Y APELLIDO (+ DNI / WhatsApp) */}
                      <td
                        className={`sticky left-[188px] z-10 w-[220px] min-w-[220px] max-w-[220px] ${rowBg} group-hover:bg-blue-50 border-r border-slate-200 p-0`}
                      >
                        <div className="flex items-center">
                          <div className="flex-1 min-w-0">
                            {canEdit ? (
                              <InlineCommitInput
                                value={student.fullName}
                                allowEmpty={false}
                                maxLength={120}
                                onCommit={(val) =>
                                  onUpdateStudentField(student.id, 'fullName', val)
                                }
                                ariaLabel="Nombre y apellido del alumno"
                                className={`w-full min-w-0 px-2.5 ${
                                  student.dni || student.phone ? 'pt-1.5 pb-0.5' : 'py-2'
                                } bg-transparent font-medium text-slate-900 focus:bg-white focus:outline-2 focus:outline-[#0B1F44] focus:outline-offset-[-2px] truncate`}
                              />
                            ) : (
                              <div
                                className={`w-full min-w-0 px-2.5 ${
                                  student.dni || student.phone ? 'pt-1.5 pb-0.5' : 'py-2'
                                } font-medium text-slate-900 truncate`}
                              >
                                {student.fullName}
                              </div>
                            )}
                            {(student.dni || student.phone) && (
                              <div className="px-2.5 pb-1 text-[10px] font-mono text-slate-500 truncate">
                                {[
                                  student.dni ? `DNI ${student.dni}` : '',
                                  student.phone ? `WA ${student.phone}` : '',
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                            )}
                          </div>
                          {selectedBranch === 'ALL' && student.branch && (
                            <span
                              title={getBranchShortLabel(student.branch)}
                              className={`text-[9px] font-bold px-1 py-0.5 rounded border shrink-0 mr-1 ${getBranchBadgeClasses(
                                student.branch
                              )}`}
                            >
                              {getBranchShortLabel(student.branch).split(' ')[0]}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenStudentAccount(student.id)}
                            title={`Estado de Cuenta y Boletas de ${student.fullName}`}
                            className="p-1.5 text-slate-400 hover:text-[#0B1F44] rounded transition-colors cursor-pointer shrink-0"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => onDeleteStudent(student.id)}
                              title={`Eliminar a ${student.fullName} de este mes`}
                              className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1.5 mr-1 text-slate-400 hover:text-rose-600 rounded transition-opacity cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>

                      {/* PENSIÓN (S/) */}
                      <td
                        className={`sticky left-[408px] z-10 w-[104px] min-w-[104px] max-w-[104px] ${rowBg} group-hover:bg-blue-50 border-r border-slate-200 p-0 text-right`}
                      >
                        {canEdit && editingPensionId === student.id ? (
                          <input
                            type="number"
                            step="any"
                            min="0"
                            autoFocus
                            value={pensionDraft}
                            onChange={(e) => setPensionDraft(e.target.value)}
                            onBlur={() => commitPension(student.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitPension(student.id);
                              if (e.key === 'Escape') setEditingPensionId(null);
                            }}
                            className="w-full px-2.5 py-2 text-right font-mono font-semibold text-slate-900 bg-white outline-2 outline-blue-900 outline-offset-[-2px] no-spinner tabular-nums"
                          />
                        ) : canEdit ? (
                          <button
                            type="button"
                            onClick={() => startEditingPension(student)}
                            title="Clic para editar monto de pensión"
                            className="w-full px-2.5 py-2 text-right font-mono font-semibold text-slate-800 hover:bg-blue-100/70 tabular-nums cursor-pointer"
                          >
                            {formatSoles(student.pension)}
                          </button>
                        ) : (
                          <div className="w-full px-2.5 py-2 text-right font-mono font-semibold text-slate-800 tabular-nums">
                            {formatSoles(student.pension)}
                          </div>
                        )}
                      </td>

                      {/* PAGADO (S/) */}
                      <td
                        className={`sticky left-[512px] z-10 w-[112px] min-w-[112px] max-w-[112px] ${rowBg} group-hover:bg-blue-50 border-r border-slate-200 px-2.5 py-1.5 text-right font-mono font-bold text-emerald-800 tabular-nums whitespace-nowrap`}
                      >
                        {formatSoles(totalPaid)}
                      </td>

                      {/* RESTA / ADEUDA (S/) */}
                      <td
                        className={`sticky left-[624px] z-10 w-[140px] min-w-[140px] max-w-[140px] border-r-2 border-slate-300 shadow-[2px_0_5px_-2px_rgba(15,23,42,0.12)] px-2.5 py-1.5 text-right tabular-nums whitespace-nowrap ${
                          debt > 0
                            ? 'bg-rose-50 group-hover:bg-rose-100 text-rose-700'
                            : 'bg-emerald-50 group-hover:bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {debt > 0 ? (
                          <div className="inline-flex items-center justify-end gap-1 text-rose-700 font-bold font-mono">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{formatSoles(debt)}</span>
                          </div>
                        ) : (
                          <div className="inline-flex items-center justify-end gap-1 text-emerald-700 font-semibold font-mono">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{formatSoles(0)}</span>
                            <span className="text-[10px] font-sans font-semibold text-emerald-800">
                              {credit > 0 ? `(+${credit.toFixed(2)})` : 'Al día'}
                            </span>
                          </div>
                        )}
                      </td>

                      {/* DAILY CELLS */}
                      {days.map((d) => {
                        const val = student.dailyPayments[d.day] || 0;
                        const isToday = isCurrentMonthYear && d.day === todayDay;
                        const isFocused = !isToday && focusedDay === d.day;

                        return (
                          <td
                            key={`cell-${student.id}-${d.day}`}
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
                            {canEdit ? (
                              <button
                                type="button"
                                onClick={() => onOpenQuickPaymentForCell(student.id, d.day)}
                                title={`${student.fullName} · ${d.weekdayFull} ${d.day}: ${
                                  val > 0
                                    ? `${formatSoles(val)} (clic para agregar abono con boleta)`
                                    : 'Sin abono (clic para registrar pago y boleta)'
                                }`}
                                className={`w-full h-8 px-1.5 text-right font-mono text-xs tabular-nums transition-colors cursor-pointer ${
                                  val > 0
                                    ? 'font-semibold text-slate-900 hover:bg-emerald-100/80'
                                    : 'text-slate-300 hover:bg-emerald-50 hover:text-emerald-700'
                                }`}
                              >
                                {val > 0 ? formatCompactNumber(val) : '·'}
                              </button>
                            ) : (
                              <div
                                className={`w-full h-8 px-1.5 flex items-center justify-end font-mono text-xs tabular-nums ${
                                  val > 0 ? 'font-semibold text-slate-900' : 'text-slate-300'
                                }`}
                              >
                                {val > 0 ? formatCompactNumber(val) : '·'}
                              </div>
                            )}
                          </td>
                        );
                      })}

                      {/* TOTAL PAGADO */}
                      <td
                        className={`sticky right-0 z-10 ${
                          isEven ? 'bg-slate-100' : 'bg-slate-50'
                        } group-hover:bg-blue-50 border-l border-slate-300 px-3 py-1.5 text-right font-mono font-bold text-slate-900 tabular-nums`}
                      >
                        {formatSoles(totalPaid)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>

            {/* Sticky Bottom Footer Row: INGRESOS DIARIOS */}
            <tfoot>
              <tr className="bg-[#0B1F44] text-white font-semibold border-t-2 border-blue-900">
                <td
                  colSpan={3}
                  className="sticky left-0 z-20 w-[408px] min-w-[408px] bg-[#0B1F44] border-r border-blue-900/70 px-3 py-2.5 text-left text-xs font-bold tracking-wide"
                >
                  INGRESOS DIARIOS ({students.length}{' '}
                  {students.length === 1 ? 'alumno' : 'alumnos'})
                </td>
                <td className="sticky left-[408px] z-20 w-[104px] min-w-[104px] max-w-[104px] bg-[#0B1F44] border-r border-blue-900/70 px-2.5 py-2.5 text-right font-mono text-xs tabular-nums text-blue-100 whitespace-nowrap">
                  {formatSoles(summary.totalPensionExpected)}
                </td>
                <td className="sticky left-[512px] z-20 w-[112px] min-w-[112px] max-w-[112px] bg-[#0B1F44] border-r border-blue-900/70 px-2.5 py-2.5 text-right font-mono text-xs font-bold tabular-nums text-emerald-300 whitespace-nowrap">
                  {formatSoles(summary.totalPaid)}
                </td>
                <td className="sticky left-[624px] z-20 w-[140px] min-w-[140px] max-w-[140px] bg-[#0B1F44] border-r-2 border-blue-800 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.35)] px-2.5 py-2.5 text-right font-mono text-xs font-bold tabular-nums text-rose-300 whitespace-nowrap">
                  {formatSoles(summary.totalDebt)}
                </td>

                {days.map((d) => {
                  const dayTotal = summary.dailyTotals[d.day] || 0;
                  const isToday = isCurrentMonthYear && d.day === todayDay;
                  return (
                    <td
                      key={`tot-inc-${d.day}`}
                      className={`px-1 py-2.5 text-right font-mono text-[11px] tabular-nums ${
                        isToday
                          ? 'border-x-2 border-b-2 border-[#E03A24] bg-[#162d59]'
                          : d.isWeekend
                          ? 'border-r border-blue-900/60 bg-rose-950/60'
                          : 'border-r border-blue-900/60 bg-[#0B1F44]'
                      } ${dayTotal > 0 ? 'text-emerald-300 font-bold' : 'text-blue-300/60'}`}
                    >
                      {dayTotal > 0 ? formatCompactNumber(dayTotal) : '0'}
                    </td>
                  );
                })}

                <td className="sticky right-0 z-20 bg-emerald-700 border-l border-emerald-500 px-3 py-2.5 text-right font-mono text-xs font-bold tabular-nums text-white">
                  {formatSoles(summary.totalPaid)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
};
