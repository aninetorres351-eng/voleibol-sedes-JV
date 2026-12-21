import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Clock,
  FileImage,
  FileText,
  Paperclip,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BranchFilter,
  BranchId,
  Modality,
  MovementRecord,
  MovementType,
  PaymentMethod,
  UserRole,
} from '../types/club';
import {
  formatSoles,
  MONTH_NAMES,
  parseIsoDateString,
  roundCurrency,
} from '../utils/calendar';
import {
  BRANCH_IDS,
  getBranchBadgeClasses,
  getBranchFilterLabel,
  getBranchLabel,
  getBranchLogo,
  getBranchShortLabel,
  sanitizeBranchId,
} from '../utils/branches';

interface MovementHistoryViewProps {
  movements: MovementRecord[];
  selectedYear: number;
  selectedModality: Modality;
  selectedBranch: BranchFilter;
  userRole: UserRole;
  onDeleteMovement: (movementId: string, evidenceId?: string) => void;
  onViewEvidence: (movement: MovementRecord) => void;
}

export const MovementHistoryView: React.FC<MovementHistoryViewProps> = ({
  movements,
  selectedYear,
  selectedModality,
  selectedBranch,
  userRole,
  onDeleteMovement,
  onViewEvidence,
}) => {
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState<'ALL' | BranchId>('ALL');
  const [modalityFilter, setModalityFilter] = useState<'ALL' | Modality>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | MovementType>('ALL');
  const [methodFilter, setMethodFilter] = useState<'ALL' | PaymentMethod>('ALL');
  const [yearFilter, setYearFilter] = useState<'ALL' | 'SELECTED'>('ALL');
  const [exactDateFilter, setExactDateFilter] = useState<string>('');

  const isAdmin = userRole === 'ADMINISTRADOR';
  const canDelete = isAdmin;
  const branchLogo = getBranchLogo(selectedBranch);

  // Enforce active branch scope from top bar (non-admins are already locked)
  const branchScopedMovements = useMemo(() => {
    if (selectedBranch === 'ALL') return movements;
    return movements.filter((m) => sanitizeBranchId(m.branch) === selectedBranch);
  }, [movements, selectedBranch]);

  const filteredMovements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return branchScopedMovements.filter((m) => {
      if (
        isAdmin &&
        selectedBranch === 'ALL' &&
        branchFilter !== 'ALL' &&
        sanitizeBranchId(m.branch) !== branchFilter
      ) {
        return false;
      }
      if (modalityFilter !== 'ALL' && m.modality !== modalityFilter) return false;
      if (typeFilter !== 'ALL' && m.type !== typeFilter) return false;
      if (methodFilter !== 'ALL' && m.paymentMethod !== methodFilter) return false;
      if (yearFilter === 'SELECTED' && m.year !== selectedYear) return false;
      if (exactDateFilter) {
        const parsed = parseIsoDateString(exactDateFilter);
        if (
          m.year !== parsed.year ||
          m.monthIndex !== parsed.monthIndex ||
          m.day !== parsed.day
        ) {
          return false;
        }
      }
      if (q) {
        const hay = `${m.subject} ${m.receiptNumber ?? ''} ${m.paymentMethod ?? ''} ${m.recordedBy ?? ''} ${m.dateLabel} ${m.timeLabel} ${m.modality} ${getBranchLabel(m.branch)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    branchScopedMovements,
    isAdmin,
    selectedBranch,
    branchFilter,
    search,
    modalityFilter,
    typeFilter,
    methodFilter,
    yearFilter,
    exactDateFilter,
    selectedYear,
  ]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const m of filteredMovements) {
      if (m.type === 'INGRESO') {
        income = roundCurrency(income + m.amount);
      } else {
        expense = roundCurrency(expense + m.amount);
      }
    }
    return {
      income,
      expense,
      net: roundCurrency(income - expense),
    };
  }, [filteredMovements]);

  return (
    <div className="space-y-5">
      {/* Header & Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm px-5 py-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {branchLogo && (
              <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 p-0.5 flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
                <img
                  src={branchLogo}
                  alt={`Escudo ${getBranchFilterLabel(selectedBranch)}`}
                  className="w-full h-full object-contain"
                />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-[#0B1F44] tracking-tight flex items-center gap-2">
                {!branchLogo && <Clock className="w-4 h-4 text-[#E03A24] shrink-0" />}
                <span>
                  HISTORIAL DE MOVIMIENTOS · {getBranchFilterLabel(selectedBranch)}
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Registro cronológico automático con fecha, hora exacta y comprobantes adjuntos (del más reciente al más antiguo)
              </p>
            </div>
          </div>

          <div className="text-xs text-slate-500 font-medium tabular-nums">
            Mostrando {filteredMovements.length} de {branchScopedMovements.length} movimientos
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-white to-emerald-50/80 border border-emerald-300 shadow-xs">
            <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
              Total Ingresos (filtrados)
            </div>
            <div className="text-lg sm:text-xl font-extrabold font-mono text-emerald-700 tabular-nums mt-0.5">
              + {formatSoles(totals.income)}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-white to-rose-50/80 border border-rose-300 shadow-xs">
            <div className="text-[11px] font-bold uppercase tracking-wide text-rose-800">
              Total Egresos (filtrados)
            </div>
            <div className="text-lg sm:text-xl font-extrabold font-mono text-rose-700 tabular-nums mt-0.5">
              - {formatSoles(totals.expense)}
            </div>
          </div>

          <div
            className={`p-3.5 rounded-2xl border shadow-xs ${
              totals.net >= 0
                ? 'bg-gradient-to-br from-white to-blue-50/80 border-blue-300'
                : 'bg-gradient-to-br from-white to-rose-50/80 border-rose-300'
            }`}
          >
            <div className="text-[11px] font-bold uppercase tracking-wide text-[#0B1F44]">
              Saldo Neto en Historial
            </div>
            <div
              className={`text-lg sm:text-xl font-extrabold font-mono tabular-nums mt-0.5 ${
                totals.net >= 0 ? 'text-[#0B1F44]' : 'text-rose-700'
              }`}
            >
              {formatSoles(totals.net)}
            </div>
          </div>
        </div>
      </div>

      {/* Filters & Table */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por alumno, concepto o N° de boleta..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1F44]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && selectedBranch === 'ALL' && (
              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value as 'ALL' | BranchId)}
                aria-label="Filtrar por sede"
                className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none cursor-pointer"
              >
                <option value="ALL">Todas las sedes</option>
                {BRANCH_IDS.map((b) => (
                  <option key={b} value={b}>
                    {getBranchLabel(b)}
                  </option>
                ))}
              </select>
            )}

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'ALL' | MovementType)}
              aria-label="Filtrar por tipo de movimiento"
              className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none cursor-pointer"
            >
              <option value="ALL">Todos los tipos</option>
              <option value="INGRESO">Solo Ingresos</option>
              <option value="EGRESO">Solo Egresos</option>
            </select>

            <select
              value={modalityFilter}
              onChange={(e) =>
                setModalityFilter(e.target.value as 'ALL' | Modality)
              }
              aria-label="Filtrar por modalidad"
              className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none cursor-pointer"
            >
              <option value="ALL">Todas las modalidades</option>
              <option value="ACADEMIA">ACADEMIA</option>
              <option value="VACACIONES">VACACIONES</option>
            </select>

            <select
              value={methodFilter}
              onChange={(e) =>
                setMethodFilter(e.target.value as 'ALL' | PaymentMethod)
              }
              aria-label="Filtrar por método de pago"
              className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none cursor-pointer"
            >
              <option value="ALL">Todos los métodos</option>
              <option value="Efectivo">Efectivo</option>
              <option value="Yape">Yape</option>
              <option value="Transferencia">Transferencia</option>
            </select>

            <select
              value={yearFilter}
              onChange={(e) =>
                setYearFilter(e.target.value as 'ALL' | 'SELECTED')
              }
              aria-label="Filtrar por año"
              className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none cursor-pointer"
            >
              <option value="ALL">Todos los años</option>
              <option value="SELECTED">Solo {selectedYear}</option>
            </select>

            <div className="inline-flex items-center gap-1 bg-white border border-slate-300 rounded-lg px-2 py-1 focus-within:border-[#0B1F44]">
              <Calendar className="w-3.5 h-3.5 text-[#E03A24] shrink-0 pointer-events-none" />
              <input
                type="date"
                value={exactDateFilter}
                onChange={(e) => setExactDateFilter(e.target.value)}
                aria-label="Filtrar por fecha exacta"
                className="bg-transparent text-xs font-mono font-medium text-[#0B1F44] focus:outline-none cursor-pointer"
              />
              {exactDateFilter && (
                <button
                  type="button"
                  onClick={() => setExactDateFilter('')}
                  title="Quitar filtro de fecha"
                  aria-label="Quitar filtro de fecha"
                  className="p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-[#0B1F44] text-white border-b border-blue-900">
                <th className="py-2.5 px-3 text-left font-bold whitespace-nowrap">
                  Fecha
                </th>
                <th className="py-2.5 px-3 text-left font-bold whitespace-nowrap">
                  Hora exacta
                </th>
                <th className="py-2.5 px-3 text-left font-bold whitespace-nowrap">
                  Sede
                </th>
                <th className="py-2.5 px-3 text-left font-bold whitespace-nowrap">
                  Tipo
                </th>
                <th className="py-2.5 px-3 text-left font-bold whitespace-nowrap">
                  Modalidad
                </th>
                <th className="py-2.5 px-3 text-left font-bold whitespace-nowrap">
                  Método de Pago
                </th>
                <th className="py-2.5 px-3 text-left font-bold whitespace-nowrap">
                  N° de Boleta
                </th>
                <th className="py-2.5 px-3 text-left font-bold">
                  Alumno o Concepto
                </th>
                <th className="py-2.5 px-3 text-center font-bold whitespace-nowrap">
                  Evidencia
                </th>
                <th className="py-2.5 px-3 text-left font-bold whitespace-nowrap">
                  Registrado por
                </th>
                <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">
                  Monto (S/)
                </th>
                {canDelete && (
                  <th className="py-2.5 px-3 text-center font-bold w-10">
                    <span className="sr-only">Eliminar</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredMovements.length === 0 ? (
                <tr>
                  <td
                    colSpan={canDelete ? 12 : 11}
                    className="py-12 px-6 text-center text-slate-500"
                  >
                    <div className="font-medium text-slate-700">
                      No hay movimientos registrados con los filtros actuales.
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      Cada vez que registres un pago de pensión o un egreso en{' '}
                      <strong>{selectedModality}</strong>, aparecerá aquí con su sede, fecha, hora y comprobante.
                    </div>
                  </td>
                </tr>
              ) : (
                filteredMovements.map((mov, idx) => {
                  const isIncome = mov.type === 'INGRESO';
                  const isPdf = mov.evidenceMimeType === 'application/pdf';
                  return (
                    <tr
                      key={mov.id}
                      className={
                        idx % 2 === 0
                          ? 'bg-white hover:bg-slate-50/80'
                          : 'bg-slate-50/40 hover:bg-slate-50/90'
                      }
                    >
                      <td className="py-2.5 px-3 font-mono font-semibold text-slate-800 whitespace-nowrap tabular-nums">
                        <div>{mov.dateLabel}</div>
                        <div className="text-[10px] font-sans font-normal text-slate-400">
                          {MONTH_NAMES[mov.monthIndex]} {mov.year}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap tabular-nums">
                        {mov.timeLabel}
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded-md border ${getBranchBadgeClasses(
                            mov.branch
                          )}`}
                        >
                          {getBranchShortLabel(mov.branch)}
                        </span>
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {isIncome ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md">
                            <ArrowDownLeft className="w-3 h-3" />
                            Ingreso
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold text-rose-800 bg-rose-50 border border-rose-200 rounded-md">
                            <ArrowUpRight className="w-3 h-3" />
                            Egreso
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 text-[11px] font-bold rounded-md border ${
                            mov.modality === 'ACADEMIA'
                              ? 'bg-blue-50 text-blue-900 border-blue-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {mov.modality}
                        </span>
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {mov.paymentMethod ? (
                          <span
                            className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded border ${
                              mov.paymentMethod === 'Yape'
                                ? 'bg-purple-50 text-purple-800 border-purple-200'
                                : mov.paymentMethod === 'Transferencia'
                                ? 'bg-sky-50 text-sky-800 border-sky-200'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            }`}
                          >
                            {mov.paymentMethod}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                        {mov.receiptNumber ? (
                          <span className="inline-block px-2 py-0.5 text-[11px] font-semibold bg-slate-100 text-slate-800 border border-slate-200 rounded">
                            {mov.receiptNumber}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 font-medium text-slate-900 min-w-[170px]">
                        {mov.subject}
                      </td>

                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        {mov.evidenceId ? (
                          <button
                            type="button"
                            onClick={() => onViewEvidence(mov)}
                            title={mov.evidenceName || 'Ver evidencia adjunta'}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors cursor-pointer"
                          >
                            {isPdf ? (
                              <FileText className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                            ) : mov.evidenceMimeType ? (
                              <FileImage className="w-3.5 h-3.5 text-blue-800 shrink-0" />
                            ) : (
                              <Paperclip className="w-3.5 h-3.5 text-blue-800 shrink-0" />
                            )}
                            <span>Ver Evidencia</span>
                          </button>
                        ) : (
                          <span className="text-slate-400 text-[11px]">—</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                        {mov.recordedBy ? (
                          <span className="text-[11px] font-medium text-slate-700">
                            {mov.recordedBy}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td
                        className={`py-2.5 px-3 text-right font-mono font-bold whitespace-nowrap tabular-nums ${
                          isIncome ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {isIncome ? '+ ' : '- '}
                        {formatSoles(mov.amount)}
                      </td>

                      {canDelete && (
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => onDeleteMovement(mov.id, mov.evidenceId)}
                            title="Eliminar entrada del historial"
                            aria-label={`Eliminar movimiento de ${mov.subject}`}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

