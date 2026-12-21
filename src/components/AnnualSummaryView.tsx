import React, { useMemo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type {
  BranchFilter,
  BranchId,
  Modality,
  MonthIndex,
  YearLedgerData,
} from '../types/club';
import { formatSoles } from '../utils/calendar';
import {
  BRANCH_IDS,
  getBranchBadgeClasses,
  getBranchFilterLabel,
  getBranchLabel,
  getBranchLogo,
} from '../utils/branches';
import { getAnnualSummary } from '../utils/calculations';

interface AnnualSummaryViewProps {
  year: number;
  modality: Modality;
  selectedBranch: BranchFilter;
  yearData: YearLedgerData | undefined;
  branchYearDataMap?: Record<BranchId, YearLedgerData | undefined>;
  onSelectMonth: (monthIndex: MonthIndex) => void;
}

const SHORT_MONTHS = [
  'ENE',
  'FEB',
  'MAR',
  'ABR',
  'MAY',
  'JUN',
  'JUL',
  'AGO',
  'SET',
  'OCT',
  'NOV',
  'DIC',
];

export const AnnualSummaryView: React.FC<AnnualSummaryViewProps> = ({
  year,
  modality,
  selectedBranch,
  yearData,
  branchYearDataMap,
  onSelectMonth,
}) => {
  const [hoveredMonth, setHoveredMonth] = useState<number | null>(null);
  const [hoveredLineMonth, setHoveredLineMonth] = useState<number | null>(null);
  const branchLogo = getBranchLogo(selectedBranch);

  const annual = useMemo(
    () => getAnnualSummary(yearData, year),
    [yearData, year]
  );

  const branchComparisons = useMemo(() => {
    if (selectedBranch !== 'ALL' || !branchYearDataMap) return [];
    return BRANCH_IDS.map((b) => ({
      branch: b,
      summary: getAnnualSummary(branchYearDataMap[b], year),
    }));
  }, [selectedBranch, branchYearDataMap, year]);

  // Bar chart dimensions & scaling
  const maxBarValue = useMemo(() => {
    let max = 100;
    for (const r of annual.rows) {
      if (r.totalIncome > max) max = r.totalIncome;
      if (r.totalExpenses > max) max = r.totalExpenses;
    }
    return Math.ceil(max * 1.15);
  }, [annual.rows]);

  // Line chart scaling (cumulative balance)
  const { minCum, maxCum } = useMemo(() => {
    let min = 0;
    let max = 100;
    for (const r of annual.rows) {
      if (r.cumulativeBalance < min) min = r.cumulativeBalance;
      if (r.cumulativeBalance > max) max = r.cumulativeBalance;
    }
    if (max === min) max = min + 100;
    const pad = (max - min) * 0.15;
    return {
      minCum: min < 0 ? min - pad : 0,
      maxCum: max + pad,
    };
  }, [annual.rows]);

  const barChartWidth = 680;
  const barChartHeight = 250;
  const padL = 58;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const innerW = barChartWidth - padL - padR;
  const innerH = barChartHeight - padT - padB;

  const lineChartWidth = 520;
  const lineChartHeight = 250;
  const lineInnerW = lineChartWidth - padL - padR;
  const lineInnerH = lineChartHeight - padT - padB;

  const cumPoints = annual.rows.map((row, i) => {
    const x = padL + (i / 11) * lineInnerW;
    const ratio = (row.cumulativeBalance - minCum) / (maxCum - minCum || 1);
    const y = padT + lineInnerH - ratio * lineInnerH;
    return { x, y, row };
  });

  const linePathD = cumPoints
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');

  const areaPathD = `${linePathD} L ${cumPoints[cumPoints.length - 1].x.toFixed(1)} ${(
    padT + lineInnerH
  ).toFixed(1)} L ${cumPoints[0].x.toFixed(1)} ${(padT + lineInnerH).toFixed(1)} Z`;

  return (
    <div className="space-y-5">
      {/* Annual KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-gradient-to-br from-white to-emerald-50/75 border border-emerald-300 rounded-2xl px-5 py-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
            Ingresos Totales ({year})
          </div>
          <div className="text-xl sm:text-2xl font-extrabold font-mono text-emerald-700 tabular-nums mt-1">
            {formatSoles(annual.totalIncome)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            Pactado: {formatSoles(annual.totalExpected)}
          </div>
        </div>

        <div className="bg-gradient-to-br from-white to-rose-50/75 border border-rose-300 rounded-2xl px-5 py-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wide text-rose-800">
            Egresos Totales ({year})
          </div>
          <div className="text-xl sm:text-2xl font-extrabold font-mono text-rose-700 tabular-nums mt-1">
            {formatSoles(annual.totalExpenses)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Gastos operativos anuales
          </div>
        </div>

        <div
          className={`rounded-2xl px-5 py-4 shadow-sm border ${
            annual.totalNetBalance >= 0
              ? 'bg-gradient-to-br from-white to-blue-50/80 border-blue-300'
              : 'bg-gradient-to-br from-white to-rose-50/80 border-rose-300'
          }`}
        >
          <div className="text-[11px] font-bold uppercase tracking-wide text-[#0B1F44]">
            Saldo Neto Anual ({year})
          </div>
          <div
            className={`text-xl sm:text-2xl font-extrabold font-mono tabular-nums mt-1 ${
              annual.totalNetBalance >= 0 ? 'text-[#0B1F44]' : 'text-rose-700'
            }`}
          >
            {formatSoles(annual.totalNetBalance)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Ingresos menos Egresos
          </div>
        </div>

        <div
          className={`rounded-2xl px-5 py-4 shadow-sm border ${
            annual.totalDebt > 0
              ? 'bg-gradient-to-br from-white to-amber-50/80 border-amber-300'
              : 'bg-gradient-to-br from-white to-emerald-50/60 border-emerald-300'
          }`}
        >
          <div className="text-[11px] font-bold uppercase tracking-wide text-amber-800">
            Adeudos Pendientes ({year})
          </div>
          <div
            className={`text-xl sm:text-2xl font-extrabold font-mono tabular-nums mt-1 ${
              annual.totalDebt > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {formatSoles(annual.totalDebt)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Saldo por cobrar de pensiones
          </div>
        </div>
      </div>

      {/* Comparative 3-Branch Annual Breakdown (Admin Consolidated View) */}
      {selectedBranch === 'ALL' && branchComparisons.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 bg-gradient-to-r from-[#0B1F44]/[0.04] to-white">
            <h2 className="text-sm font-extrabold text-[#0B1F44]">
              Balance Anual Comparativo por Sede · {modality} ({year})
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200">
            {branchComparisons.map(({ branch, summary }) => (
              <div key={branch} className="p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-xs font-bold px-2 py-0.5 rounded-md border ${getBranchBadgeClasses(
                      branch
                    )}`}
                  >
                    {getBranchLabel(branch)}
                  </span>
                  <span
                    className={`text-sm font-bold font-mono tabular-nums ${
                      summary.totalNetBalance >= 0 ? 'text-[#0B1F44]' : 'text-rose-700'
                    }`}
                  >
                    Neto: {formatSoles(summary.totalNetBalance)}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <div className="text-[10px] text-slate-500">Ingresos</div>
                    <div className="font-mono font-semibold text-emerald-700 tabular-nums">
                      {formatSoles(summary.totalIncome)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Egresos</div>
                    <div className="font-mono font-semibold text-rose-700 tabular-nums">
                      {formatSoles(summary.totalExpenses)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Por Cobrar</div>
                    <div className="font-mono font-semibold text-amber-700 tabular-nums">
                      {formatSoles(summary.totalDebt)}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Grouped Bar Chart: Ingresos vs Egresos */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl shadow-sm p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-extrabold text-[#0B1F44]">
                Ingresos vs Egresos Mensuales ({year})
              </h2>
              <p className="text-xs text-slate-500">
                Comparativa mensual de cobros recaudados frente a gastos del club
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <span className="w-3 h-3 rounded-xs bg-emerald-600 inline-block" />
                Ingresos
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <span className="w-3 h-3 rounded-xs bg-rose-600 inline-block" />
                Egresos
              </span>
            </div>
          </div>

          <div className="relative">
            <svg
              viewBox={`0 0 ${barChartWidth} ${barChartHeight}`}
              className="w-full h-auto overflow-visible"
              role="img"
              aria-label={`Gráfico de ingresos versus egresos por mes en ${year}`}
            >
              {/* Horizontal Gridlines */}
              {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
                const y = padT + innerH - tick * innerH;
                const val = Math.round(maxBarValue * tick);
                return (
                  <g key={tick}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={barChartWidth - padR}
                      y2={y}
                      stroke="#e2e8f0"
                      strokeDasharray={tick === 0 ? undefined : '3 3'}
                    />
                    <text
                      x={padL - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-slate-500 text-[10px] font-mono tabular-nums"
                    >
                      S/{val}
                    </text>
                  </g>
                );
              })}

              {/* Bars */}
              {annual.rows.map((row, i) => {
                const groupW = innerW / 12;
                const groupX = padL + i * groupW;
                const barW = Math.min(16, groupW * 0.34);
                const gap = 3;

                const incH = (row.totalIncome / maxBarValue) * innerH;
                const expH = (row.totalExpenses / maxBarValue) * innerH;

                const incX = groupX + groupW / 2 - barW - gap / 2;
                const expX = groupX + groupW / 2 + gap / 2;

                const isHovered = hoveredMonth === i;

                return (
                  <g
                    key={row.monthName}
                    onMouseEnter={() => setHoveredMonth(i)}
                    onMouseLeave={() => setHoveredMonth(null)}
                    onClick={() => onSelectMonth(row.monthIndex)}
                    className="cursor-pointer"
                  >
                    {isHovered && (
                      <rect
                        x={groupX + 2}
                        y={padT}
                        width={groupW - 4}
                        height={innerH}
                        rx={4}
                        fill="#f1f5f9"
                      />
                    )}
                    <rect
                      x={incX}
                      y={padT + innerH - incH}
                      width={barW}
                      height={Math.max(incH, 1)}
                      rx={2}
                      fill={isHovered ? '#047857' : '#059669'}
                    />
                    <rect
                      x={expX}
                      y={padT + innerH - expH}
                      width={barW}
                      height={Math.max(expH, 1)}
                      rx={2}
                      fill={isHovered ? '#be123c' : '#e11d48'}
                    />
                    <text
                      x={groupX + groupW / 2}
                      y={padT + innerH + 16}
                      textAnchor="middle"
                      className={`text-[10px] font-semibold ${
                        isHovered ? 'fill-slate-900' : 'fill-slate-500'
                      }`}
                    >
                      {SHORT_MONTHS[i]}
                    </text>
                  </g>
                );
              })}
            </svg>

            {hoveredMonth !== null && (
              <div className="mt-2 px-3 py-2 bg-slate-900 text-white rounded-lg text-xs flex flex-wrap items-center justify-between gap-3">
                <span className="font-bold">
                  {annual.rows[hoveredMonth].monthName} {year}
                </span>
                <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                  <span className="text-emerald-300">
                    Ingresos: {formatSoles(annual.rows[hoveredMonth].totalIncome)}
                  </span>
                  <span className="text-rose-300">
                    Egresos: {formatSoles(annual.rows[hoveredMonth].totalExpenses)}
                  </span>
                  <span className="text-blue-200 font-bold">
                    Neto: {formatSoles(annual.rows[hoveredMonth].netBalance)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Cumulative Balance Line Chart */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl shadow-sm p-5">
          <div className="mb-3">
            <h2 className="text-sm font-extrabold text-[#0B1F44]">
              Saldo Neto Acumulado ({year})
            </h2>
            <p className="text-xs text-slate-500">
              Evolución del flujo de caja acumulado mes a mes
            </p>
          </div>

          <div className="relative">
            <svg
              viewBox={`0 0 ${lineChartWidth} ${lineChartHeight}`}
              className="w-full h-auto overflow-visible"
              role="img"
              aria-label={`Gráfico de saldo neto acumulado en ${year}`}
            >
              <defs>
                <linearGradient id="cumAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0B1F44" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#0B1F44" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
                const y = padT + lineInnerH - tick * lineInnerH;
                const val = Math.round(minCum + (maxCum - minCum) * tick);
                return (
                  <g key={tick}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={lineChartWidth - padR}
                      y2={y}
                      stroke="#e2e8f0"
                      strokeDasharray={tick === 0 ? undefined : '3 3'}
                    />
                    <text
                      x={padL - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-slate-500 text-[10px] font-mono tabular-nums"
                    >
                      S/{val}
                    </text>
                  </g>
                );
              })}

              <path d={areaPathD} fill="url(#cumAreaGrad)" />
              <path
                d={linePathD}
                fill="none"
                stroke="#0B1F44"
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
              />

              {cumPoints.map((pt, i) => {
                const isHovered = hoveredLineMonth === i;
                return (
                  <g
                    key={pt.row.monthName}
                    onMouseEnter={() => setHoveredLineMonth(i)}
                    onMouseLeave={() => setHoveredLineMonth(null)}
                    onClick={() => onSelectMonth(pt.row.monthIndex)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHovered ? 6 : 3.5}
                      fill={isHovered ? '#E03A24' : '#ffffff'}
                      stroke="#0B1F44"
                      strokeWidth={2}
                    />
                    <text
                      x={pt.x}
                      y={padT + lineInnerH + 16}
                      textAnchor="middle"
                      className={`text-[10px] font-semibold ${
                        isHovered ? 'fill-[#0B1F44]' : 'fill-slate-500'
                      }`}
                    >
                      {SHORT_MONTHS[i]}
                    </text>
                  </g>
                );
              })}
            </svg>

            {hoveredLineMonth !== null && (
              <div className="mt-2 px-3 py-2 bg-[#0B1F44] text-white rounded-lg text-xs flex items-center justify-between gap-3">
                <span className="font-bold">
                  {annual.rows[hoveredLineMonth].monthName} {year}
                </span>
                <span className="font-mono tabular-nums">
                  Acumulado: {formatSoles(annual.rows[hoveredLineMonth].cumulativeBalance)}
                </span>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Consolidated 12-Month Table */}
      <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-gradient-to-r from-[#0B1F44]/[0.04] to-white flex flex-wrap items-center justify-between gap-2">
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
              <h2 className="text-sm sm:text-base font-extrabold text-[#0B1F44]">
                INGRESOS Y EGRESOS TOTAL · {modality} · {getBranchFilterLabel(selectedBranch)} ({year})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Consolidado de los 12 meses · Haz clic en cualquier mes para abrir su detalle diario
              </p>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-[#0B1F44] text-white border-b border-blue-900 text-xs">
                <th className="px-4 py-3 text-left font-bold">MES</th>
                <th className="px-3 py-3 text-right font-bold">ALUMNOS</th>
                <th className="px-3 py-3 text-right font-bold">PENSIONES PACTADAS</th>
                <th className="px-3 py-3 text-right font-bold text-emerald-300">
                  TOTAL INGRESOS
                </th>
                <th className="px-3 py-3 text-right font-bold text-amber-300">
                  POR COBRAR
                </th>
                <th className="px-3 py-3 text-right font-bold text-rose-300">
                  TOTAL EGRESOS
                </th>
                <th className="px-4 py-3 text-right font-bold text-white">
                  SALDO NETO (ING. - EGR.)
                </th>
                <th className="px-4 py-3 text-right font-bold">ACUMULADO</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {annual.rows.map((row, idx) => (
                <tr
                  key={row.monthName}
                  onClick={() => onSelectMonth(row.monthIndex)}
                  className={`${
                    idx % 2 === 1 ? 'bg-slate-50/80' : 'bg-white'
                  } hover:bg-blue-50/70 transition-colors cursor-pointer group`}
                >
                  <td className="px-4 py-2.5 font-semibold text-slate-900">
                    <span className="inline-flex items-center gap-1.5 group-hover:text-[#0B1F44]">
                      {row.monthName}
                      <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-[#E03A24]" />
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-slate-600 tabular-nums">
                    {row.studentCount}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-slate-600 tabular-nums">
                    {formatSoles(row.totalExpected)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                    {formatSoles(row.totalIncome)}
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                      row.totalDebt > 0 ? 'text-amber-700 font-medium' : 'text-slate-400'
                    }`}
                  >
                    {formatSoles(row.totalDebt)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold text-rose-700 tabular-nums">
                    {formatSoles(row.totalExpenses)}
                  </td>
                  <td
                    className={`px-4 py-2.5 text-right font-mono font-bold tabular-nums ${
                      row.netBalance >= 0 ? 'text-[#0B1F44]' : 'text-rose-700'
                    }`}
                  >
                    {formatSoles(row.netBalance)}
                  </td>
                  <td
                    className={`px-4 py-2.5 text-right font-mono font-semibold tabular-nums ${
                      row.cumulativeBalance >= 0 ? 'text-slate-800' : 'text-rose-700'
                    }`}
                  >
                    {formatSoles(row.cumulativeBalance)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-[#0B1F44] text-white font-bold border-t-2 border-blue-900">
                <td className="px-4 py-3 text-left text-xs tracking-wide">
                  TOTAL ANUAL {year}
                </td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-blue-200">
                  —
                </td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-blue-100">
                  {formatSoles(annual.totalExpected)}
                </td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-emerald-300">
                  {formatSoles(annual.totalIncome)}
                </td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-amber-300">
                  {formatSoles(annual.totalDebt)}
                </td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-rose-300">
                  {formatSoles(annual.totalExpenses)}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-white bg-[#163166]">
                  {formatSoles(annual.totalNetBalance)}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-blue-100">
                  {formatSoles(annual.totalNetBalance)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
};
