import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Check,
  ClipboardCopy,
  FileCheck2,
  X,
} from 'lucide-react';
import type {
  BranchFilter,
  Modality,
  MonthIndex,
  MovementRecord,
  PaymentMethod,
} from '../types/club';
import {
  formatDateLabel,
  formatSoles,
  MONTH_NAMES,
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

interface DailyClosingModalProps {
  isOpen: boolean;
  movements: MovementRecord[];
  selectedBranch: BranchFilter;
  activeModality: Modality;
  onClose: () => void;
}

type ModalityScope = 'ALL' | Modality;

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoDate(dateStr: string): {
  year: number;
  monthIndex: MonthIndex;
  day: number;
} {
  const parts = dateStr.split('-').map(Number);
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    const [y, m, d] = parts;
    return {
      year: y,
      monthIndex: Math.min(11, Math.max(0, m - 1)) as MonthIndex,
      day: Math.min(31, Math.max(1, d)),
    };
  }
  const now = new Date();
  return {
    year: now.getFullYear(),
    monthIndex: now.getMonth() as MonthIndex,
    day: now.getDate(),
  };
}

const PAYMENT_METHODS: PaymentMethod[] = ['Efectivo', 'Yape', 'Transferencia'];

export const DailyClosingModal: React.FC<DailyClosingModalProps> = ({
  isOpen,
  movements,
  selectedBranch,
  activeModality,
  onClose,
}) => {
  const [dateStr, setDateStr] = useState<string>(() => getTodayDateString());
  const [modalityScope, setModalityScope] = useState<ModalityScope>('ALL');
  const [copied, setCopied] = useState(false);
  const branchLogo = getBranchLogo(selectedBranch);

  const parsedDate = useMemo(() => parseIsoDate(dateStr), [dateStr]);
  const targetDateLabel = useMemo(
    () => formatDateLabel(parsedDate.year, parsedDate.monthIndex, parsedDate.day),
    [parsedDate]
  );

  const dailyMovements = useMemo(() => {
    const filtered = movements.filter((m) => {
      if (
        selectedBranch !== 'ALL' &&
        sanitizeBranchId(m.branch) !== selectedBranch
      ) {
        return false;
      }
      if (modalityScope !== 'ALL' && m.modality !== modalityScope) {
        return false;
      }
      const matchesTuple =
        m.year === parsedDate.year &&
        m.monthIndex === parsedDate.monthIndex &&
        m.day === parsedDate.day;
      return matchesTuple || m.dateLabel === targetDateLabel;
    });

    return [...filtered].sort((a, b) => a.recordedAtMs - b.recordedAtMs);
  }, [movements, selectedBranch, modalityScope, parsedDate, targetDateLabel]);

  const metrics = useMemo(() => {
    let totalIncome = 0;
    let totalExpenses = 0;
    const byMethod: Record<
      PaymentMethod,
      { income: number; expense: number; net: number }
    > = {
      Efectivo: { income: 0, expense: 0, net: 0 },
      Yape: { income: 0, expense: 0, net: 0 },
      Transferencia: { income: 0, expense: 0, net: 0 },
    };

    for (const m of dailyMovements) {
      const method: PaymentMethod =
        m.paymentMethod === 'Yape' || m.paymentMethod === 'Transferencia'
          ? m.paymentMethod
          : 'Efectivo';

      if (m.type === 'INGRESO') {
        totalIncome = roundCurrency(totalIncome + m.amount);
        byMethod[method].income = roundCurrency(byMethod[method].income + m.amount);
      } else {
        totalExpenses = roundCurrency(totalExpenses + m.amount);
        byMethod[method].expense = roundCurrency(byMethod[method].expense + m.amount);
      }
    }

    for (const method of PAYMENT_METHODS) {
      byMethod[method].net = roundCurrency(
        byMethod[method].income - byMethod[method].expense
      );
    }

    const branchBreakdown =
      selectedBranch === 'ALL'
        ? BRANCH_IDS.map((b) => {
            let bInc = 0;
            let bExp = 0;
            for (const m of dailyMovements) {
              if (sanitizeBranchId(m.branch) !== b) continue;
              if (m.type === 'INGRESO') bInc = roundCurrency(bInc + m.amount);
              else bExp = roundCurrency(bExp + m.amount);
            }
            return {
              branch: b,
              income: bInc,
              expenses: bExp,
              net: roundCurrency(bInc - bExp),
            };
          })
        : [];

    return {
      totalIncome,
      totalExpenses,
      netBalance: roundCurrency(totalIncome - totalExpenses),
      byMethod,
      branchBreakdown,
    };
  }, [dailyMovements, selectedBranch]);

  const whatsappText = useMemo(() => {
    const branchTitle = getBranchFilterLabel(selectedBranch);
    const scopeLabel =
      modalityScope === 'ALL'
        ? 'ACADEMIA + VACACIONES'
        : modalityScope;

    const lines: string[] = [
      `*CIERRE DIARIO DE CAJA - VOLEIBOL JV*`,
      `Sede: ${branchTitle}`,
      `Fecha: ${targetDateLabel} (${parsedDate.day} de ${MONTH_NAMES[parsedDate.monthIndex]} ${parsedDate.year})`,
      `Modalidad: ${scopeLabel}`,
      ``,
      `*RESUMEN DEL DÍA:*`,
      `• Total Ingresos: + ${formatSoles(metrics.totalIncome)}`,
      `• Total Egresos: - ${formatSoles(metrics.totalExpenses)}`,
      `• *Saldo Neto de Caja: ${formatSoles(metrics.netBalance)}*`,
      ``,
      `*DESGLOSE POR MÉTODO DE PAGO:*`,
      ...PAYMENT_METHODS.map(
        (m) =>
          `• ${m}: Ing. ${formatSoles(metrics.byMethod[m].income)} | Egr. ${formatSoles(metrics.byMethod[m].expense)} | Neto ${formatSoles(metrics.byMethod[m].net)}`
      ),
    ];

    if (selectedBranch === 'ALL' && metrics.branchBreakdown.length > 0) {
      lines.push(``, `*RESUMEN POR SEDE:*`);
      for (const b of metrics.branchBreakdown) {
        lines.push(
          `• ${getBranchLabel(b.branch)}: Ing. ${formatSoles(b.income)} | Egr. ${formatSoles(b.expenses)} | Neto ${formatSoles(b.net)}`
        );
      }
    }

    lines.push(``, `*MOVIMIENTOS (${dailyMovements.length}):*`);
    if (dailyMovements.length === 0) {
      lines.push(`Sin movimientos registrados en esta fecha.`);
    } else {
      dailyMovements.forEach((mov, idx) => {
        const sign = mov.type === 'INGRESO' ? '+' : '-';
        const method = mov.paymentMethod ?? 'Efectivo';
        const receipt = mov.receiptNumber ? ` · Bol. ${mov.receiptNumber}` : '';
        const branchTag =
          selectedBranch === 'ALL'
            ? ` [${getBranchShortLabel(mov.branch)}]`
            : '';
        lines.push(
          `${idx + 1}. [${mov.timeLabel}] ${mov.type}${branchTag} · ${mov.subject} (${method}${receipt}) -> ${sign} ${formatSoles(mov.amount)}`
        );
      });
    }

    return lines.join('\n');
  }, [
    selectedBranch,
    modalityScope,
    targetDateLabel,
    parsedDate,
    metrics,
    dailyMovements,
  ]);

  if (!isOpen) return null;

  const handleCopyWhatsApp = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(whatsappText);
      } else {
        throw new Error('Clipboard API unavailable');
      }
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = whatsappText;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2600);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0B1F44]/60 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="daily-closing-title"
        className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Top Navy Header */}
        <div className="px-5 py-4 bg-[#0B1F44] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {branchLogo ? (
              <div className="w-11 h-11 rounded-xl bg-white p-0.5 flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
                <img
                  src={branchLogo}
                  alt={`Escudo ${getBranchFilterLabel(selectedBranch)}`}
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              <div className="w-10 h-10 rounded-xl bg-[#E03A24] text-white flex items-center justify-center shrink-0 shadow-xs">
                <FileCheck2 className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <h3
                id="daily-closing-title"
                className="text-sm sm:text-base font-extrabold tracking-tight truncate"
              >
                Informe de Cierre Diario de Caja
              </h3>
              <p className="text-xs text-blue-200 truncate mt-0.5">
                {getBranchFilterLabel(selectedBranch)} · Fecha: {targetDateLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 text-blue-200 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Date & Modality Controls */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-bold text-[#0B1F44]">
              <Calendar className="w-4 h-4 text-[#E03A24]" />
              <span>Fecha de cierre:</span>
              <input
                type="date"
                value={dateStr}
                onChange={(e) => {
                  setDateStr(e.target.value);
                  setCopied(false);
                }}
                className="px-2.5 py-1.5 text-xs font-mono font-bold text-[#0B1F44] bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1F44] cursor-pointer"
              />
            </label>

            <button
              type="button"
              onClick={() => {
                setDateStr(getTodayDateString());
                setCopied(false);
              }}
              className="px-2.5 py-1.5 text-[11px] font-semibold text-[#0B1F44] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer"
            >
              Hoy
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {(
              [
                { key: 'ALL', label: 'Toda la Sede (Ambas)' },
                { key: 'ACADEMIA', label: 'Solo ACADEMIA' },
                { key: 'VACACIONES', label: 'Solo VACACIONES' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  setModalityScope(opt.key);
                  setCopied(false);
                }}
                title={
                  opt.key === 'ALL'
                    ? 'Suma ACADEMIA y VACACIONES para el cuadre real de caja'
                    : `Mostrar solo ${opt.key} (actual: ${activeModality})`
                }
                className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  modalityScope === opt.key
                    ? 'bg-[#0B1F44] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#0B1F44]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* 3 Main KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-2xl bg-gradient-to-br from-white to-emerald-50/80 border border-emerald-300 shadow-sm">
              <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                Total Ingresos del Día
              </div>
              <div className="text-xl sm:text-2xl font-extrabold font-mono text-emerald-700 tabular-nums mt-1">
                + {formatSoles(metrics.totalIncome)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {dailyMovements.filter((m) => m.type === 'INGRESO').length} cobro(s) registrado(s)
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-gradient-to-br from-white to-rose-50/80 border border-rose-300 shadow-sm">
              <div className="text-[11px] font-bold uppercase tracking-wide text-rose-800">
                Total Egresos del Día
              </div>
              <div className="text-xl sm:text-2xl font-extrabold font-mono text-rose-700 tabular-nums mt-1">
                - {formatSoles(metrics.totalExpenses)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {dailyMovements.filter((m) => m.type === 'EGRESO').length} gasto(s) registrado(s)
              </div>
            </div>

            <div
              className={`p-4 rounded-2xl border shadow-sm ${
                metrics.netBalance >= 0
                  ? 'bg-gradient-to-br from-white to-blue-50/90 border-blue-300'
                  : 'bg-gradient-to-br from-white to-rose-50/90 border-rose-300'
              }`}
            >
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#0B1F44]">
                Saldo Neto de Caja
              </div>
              <div
                className={`text-xl sm:text-2xl font-extrabold font-mono tabular-nums mt-1 ${
                  metrics.netBalance >= 0 ? 'text-[#0B1F44]' : 'text-rose-700'
                }`}
              >
                {formatSoles(metrics.netBalance)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {getBranchFilterLabel(selectedBranch)}
              </div>
            </div>
          </div>

          {/* Payment Methods Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {PAYMENT_METHODS.map((method) => {
              const row = metrics.byMethod[method];
              return (
                <div
                  key={method}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-bold text-[#0B1F44]">{method}</div>
                    <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                      Ing. {formatSoles(row.income)} · Egr. {formatSoles(row.expense)}
                    </div>
                  </div>
                  <div
                    className={`font-mono font-extrabold tabular-nums ${
                      row.net >= 0 ? 'text-[#0B1F44]' : 'text-rose-700'
                    }`}
                  >
                    {formatSoles(row.net)}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Branch Breakdown when Consolidated ALL is active */}
          {selectedBranch === 'ALL' && metrics.branchBreakdown.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {metrics.branchBreakdown.map((b) => (
                <div
                  key={b.branch}
                  className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs space-y-1"
                >
                  <span
                    className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded border ${getBranchBadgeClasses(
                      b.branch
                    )}`}
                  >
                    {getBranchLabel(b.branch)}
                  </span>
                  <div className="flex items-center justify-between font-mono text-[11px] tabular-nums pt-0.5">
                    <span className="text-emerald-700 font-semibold">
                      +{formatSoles(b.income)}
                    </span>
                    <span className="text-rose-700 font-semibold">
                      -{formatSoles(b.expenses)}
                    </span>
                    <span className="text-[#0B1F44] font-bold">
                      {formatSoles(b.net)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Daily Movements List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-[#0B1F44] uppercase tracking-wide">
                Detalle de Movimientos del Día ({dailyMovements.length})
              </h4>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-[#0B1F44] text-white">
                    <th className="py-2 px-3 text-left font-bold whitespace-nowrap">
                      Hora
                    </th>
                    {selectedBranch === 'ALL' && (
                      <th className="py-2 px-3 text-left font-bold whitespace-nowrap">
                        Sede
                      </th>
                    )}
                    <th className="py-2 px-3 text-left font-bold whitespace-nowrap">
                      Tipo
                    </th>
                    <th className="py-2 px-3 text-left font-bold whitespace-nowrap">
                      Modalidad
                    </th>
                    <th className="py-2 px-3 text-left font-bold whitespace-nowrap">
                      Método
                    </th>
                    <th className="py-2 px-3 text-left font-bold whitespace-nowrap">
                      Boleta
                    </th>
                    <th className="py-2 px-3 text-left font-bold">
                      Alumno / Concepto
                    </th>
                    <th className="py-2 px-3 text-right font-bold whitespace-nowrap">
                      Monto (S/)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {dailyMovements.length === 0 ? (
                    <tr>
                      <td
                        colSpan={selectedBranch === 'ALL' ? 8 : 7}
                        className="py-8 px-4 text-center text-slate-500"
                      >
                        No hay ingresos ni egresos registrados el{' '}
                        <strong className="text-[#0B1F44]">{targetDateLabel}</strong> en{' '}
                        {getBranchFilterLabel(selectedBranch)}.
                      </td>
                    </tr>
                  ) : (
                    dailyMovements.map((mov, idx) => {
                      const isIncome = mov.type === 'INGRESO';
                      return (
                        <tr
                          key={mov.id}
                          className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}
                        >
                          <td className="py-2 px-3 font-mono text-slate-700 whitespace-nowrap tabular-nums">
                            {mov.timeLabel}
                          </td>
                          {selectedBranch === 'ALL' && (
                            <td className="py-2 px-3 whitespace-nowrap">
                              <span
                                className={`inline-block px-1.5 py-0.5 text-[10px] font-bold rounded border ${getBranchBadgeClasses(
                                  mov.branch
                                )}`}
                              >
                                {getBranchShortLabel(mov.branch)}
                              </span>
                            </td>
                          )}
                          <td className="py-2 px-3 whitespace-nowrap">
                            {isIncome ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                                <ArrowDownLeft className="w-3 h-3" />
                                Ingreso
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700">
                                <ArrowUpRight className="w-3 h-3" />
                                Egreso
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-[11px] font-semibold text-slate-700 whitespace-nowrap">
                            {mov.modality}
                          </td>
                          <td className="py-2 px-3 text-[11px] font-semibold text-slate-800 whitespace-nowrap">
                            {mov.paymentMethod ?? 'Efectivo'}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-700 whitespace-nowrap">
                            {mov.receiptNumber || '—'}
                          </td>
                          <td className="py-2 px-3 font-medium text-slate-900 min-w-[160px]">
                            {mov.subject}
                          </td>
                          <td
                            className={`py-2 px-3 text-right font-mono font-bold whitespace-nowrap tabular-nums ${
                              isIncome ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {isIncome ? '+ ' : '- '}
                            {formatSoles(mov.amount)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* WhatsApp Preview */}
          <details className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs">
            <summary className="font-bold text-[#0B1F44] cursor-pointer select-none">
              Vista previa del texto para WhatsApp
            </summary>
            <pre className="mt-2 whitespace-pre-wrap font-mono text-[11px] text-slate-700 bg-white border border-slate-200 rounded-lg p-3 max-h-48 overflow-y-auto">
              {whatsappText}
            </pre>
          </details>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="text-[11px] text-slate-500">
            Formato listo para pegar en cualquier chat o grupo de WhatsApp.
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              Cerrar
            </button>
            <button
              type="button"
              onClick={() => void handleCopyWhatsApp()}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white rounded-lg shadow-xs transition-colors cursor-pointer ${
                copied
                  ? 'bg-emerald-700 hover:bg-emerald-800'
                  : 'bg-[#E03A24] hover:bg-[#c8301c]'
              }`}
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4" />
                  Resumen copiado para WhatsApp ✓
                </>
              ) : (
                <>
                  <ClipboardCopy className="w-4 h-4" />
                  Copiar Resumen para WhatsApp
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
