import React, { useMemo, useState } from 'react';
import {
  Check,
  FileImage,
  FileText,
  Paperclip,
  Pencil,
  Plus,
  ReceiptText,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Modality,
  MonthIndex,
  MovementRecord,
  PaymentMethod,
  StudentPaymentRow,
  UserRole,
} from '../types/club';
import { formatSoles, MONTH_NAMES, roundCurrency } from '../utils/calendar';
import { getBranchLabel } from '../utils/branches';
import {
  getStudentCredit,
  getStudentDebt,
  getStudentTotalPaid,
} from '../utils/calculations';

interface StudentAccountModalProps {
  isOpen: boolean;
  student: StudentPaymentRow;
  year: number;
  monthIndex: MonthIndex;
  modality: Modality;
  daysInMonth: number;
  studentMovements: MovementRecord[];
  userRole: UserRole;
  onClose: () => void;
  onUpdateInstallment: (
    movement: MovementRecord,
    nextAmount: number,
    nextReceiptNumber: string,
    nextPaymentMethod: PaymentMethod
  ) => void;
  onDeleteInstallment: (movement: MovementRecord) => void;
  onAddNewPayment: (studentId: string) => void;
  onViewEvidence: (movement: MovementRecord) => void;
}

export const StudentAccountModal: React.FC<StudentAccountModalProps> = ({
  isOpen,
  student,
  year,
  monthIndex,
  modality,
  daysInMonth,
  studentMovements,
  userRole,
  onClose,
  onUpdateInstallment,
  onDeleteInstallment,
  onAddNewPayment,
  onViewEvidence,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editReceipt, setEditReceipt] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editMethod, setEditMethod] = useState<PaymentMethod>('Efectivo');

  const isAdmin = userRole === 'ADMINISTRADOR';
  const canAddPayment = userRole === 'ADMINISTRADOR' || userRole === 'EDITOR';

  const totalPaid = useMemo(
    () => getStudentTotalPaid(student, daysInMonth),
    [student, daysInMonth]
  );
  const debt = useMemo(
    () => getStudentDebt(student, daysInMonth),
    [student, daysInMonth]
  );
  const credit = useMemo(
    () => getStudentCredit(student, daysInMonth),
    [student, daysInMonth]
  );

  const trackedTotal = useMemo(
    () =>
      roundCurrency(
        studentMovements.reduce((sum, m) => sum + (m.amount || 0), 0)
      ),
    [studentMovements]
  );
  const untrackedDiff = roundCurrency(totalPaid - trackedTotal);

  if (!isOpen) return null;

  const startEdit = (mov: MovementRecord) => {
    if (!isAdmin) return;
    setEditingId(mov.id);
    setEditReceipt(mov.receiptNumber ?? '');
    setEditAmount(String(mov.amount));
    setEditMethod(mov.paymentMethod ?? 'Efectivo');
  };

  const commitEdit = (mov: MovementRecord) => {
    const parsed = parseFloat(editAmount.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    onUpdateInstallment(mov, roundCurrency(parsed), editReceipt.trim(), editMethod);
    setEditingId(null);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="student-account-title"
        className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-blue-900 text-white flex items-center justify-center shrink-0">
              <ReceiptText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3
                id="student-account-title"
                className="text-sm font-bold text-slate-900 truncate"
              >
                Estado de Cuenta y Boletas del Alumno
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 truncate">
                <strong className="text-slate-900">{student.fullName}</strong> ·{' '}
                {getBranchLabel(student.branch)} · {modality} · {MONTH_NAMES[monthIndex]} {year}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-3 gap-3 px-5 py-4 border-b border-slate-200 bg-white">
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-semibold text-slate-500">
              Pensión Mensual
            </div>
            <div className="text-base sm:text-lg font-bold font-mono text-slate-900 tabular-nums mt-0.5">
              {formatSoles(student.pension)}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200">
            <div className="text-[11px] font-semibold text-emerald-800">
              Total Pagado
            </div>
            <div className="text-base sm:text-lg font-bold font-mono text-emerald-700 tabular-nums mt-0.5">
              {formatSoles(totalPaid)}
            </div>
          </div>

          <div
            className={`p-3 rounded-lg border ${
              debt > 0
                ? 'bg-rose-50/70 border-rose-200'
                : 'bg-emerald-50/40 border-emerald-200'
            }`}
          >
            <div
              className={`text-[11px] font-semibold ${
                debt > 0 ? 'text-rose-800' : 'text-emerald-800'
              }`}
            >
              Saldo Pendiente (Adeuda)
            </div>
            <div
              className={`text-base sm:text-lg font-bold font-mono tabular-nums mt-0.5 ${
                debt > 0 ? 'text-rose-700' : 'text-emerald-700'
              }`}
            >
              {formatSoles(debt)}
              {credit > 0 && (
                <span className="ml-1.5 text-[11px] font-sans font-semibold text-emerald-700">
                  (+{credit.toFixed(2)} a favor)
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Installments Table */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wide">
              Historial de Abonos y Boletas ({studentMovements.length})
            </h4>
            {isAdmin && (
              <span className="text-[11px] text-slate-500">
                Puedes editar o eliminar un abono si hubo error
              </span>
            )}
          </div>

          <div className="border border-slate-200 rounded-lg overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="py-2 px-3 text-left font-bold whitespace-nowrap">
                    Fecha
                  </th>
                  <th className="py-2 px-3 text-left font-bold whitespace-nowrap">
                    Hora exacta
                  </th>
                  <th className="py-2 px-3 text-left font-bold whitespace-nowrap">
                    Método
                  </th>
                  <th className="py-2 px-3 text-left font-bold whitespace-nowrap">
                    N° de Boleta
                  </th>
                  <th className="py-2 px-3 text-center font-bold whitespace-nowrap">
                    Evidencia
                  </th>
                  <th className="py-2 px-3 text-right font-bold whitespace-nowrap">
                    Monto pagado (S/)
                  </th>
                  {isAdmin && (
                    <th className="py-2 px-3 text-center font-bold w-20">
                      Acciones
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {studentMovements.length === 0 ? (
                  <tr>
                    <td
                      colSpan={isAdmin ? 7 : 6}
                      className="py-8 px-4 text-center text-slate-500"
                    >
                      Aún no hay abonos con boleta registrados para este alumno en{' '}
                      <strong>{MONTH_NAMES[monthIndex]}</strong>.
                    </td>
                  </tr>
                ) : (
                  studentMovements.map((mov, idx) => {
                    const isEditing = isAdmin && editingId === mov.id;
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
                          {mov.dateLabel}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap tabular-nums">
                          <div>{mov.timeLabel}</div>
                          {mov.recordedBy && (
                            <div className="text-[10px] font-sans text-slate-400 truncate max-w-[120px]">
                              Por: {mov.recordedBy}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {isEditing ? (
                            <select
                              value={editMethod}
                              onChange={(e) =>
                                setEditMethod(e.target.value as PaymentMethod)
                              }
                              className="px-2 py-1 text-xs bg-white border border-blue-900 rounded focus:outline-none"
                            >
                              <option value="Efectivo">Efectivo</option>
                              <option value="Yape">Yape</option>
                              <option value="Transferencia">Transferencia</option>
                            </select>
                          ) : mov.paymentMethod ? (
                            <span className="inline-block px-2 py-0.5 text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 rounded">
                              {mov.paymentMethod}
                            </span>
                          ) : (
                            <span className="text-slate-400 text-[11px]">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono">
                          {isEditing ? (
                            <input
                              type="text"
                              maxLength={40}
                              value={editReceipt}
                              onChange={(e) => setEditReceipt(e.target.value)}
                              placeholder="N° de Boleta"
                              className="w-full px-2 py-1 text-xs font-mono bg-white border border-blue-900 rounded focus:outline-none"
                            />
                          ) : mov.receiptNumber ? (
                            <span className="inline-block px-2 py-0.5 text-[11px] font-semibold bg-blue-50 text-blue-900 border border-blue-200 rounded">
                              {mov.receiptNumber}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">
                              Sin N° boleta
                            </span>
                          )}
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
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700 whitespace-nowrap tabular-nums">
                          {isEditing ? (
                            <input
                              type="number"
                              step="any"
                              min="0.01"
                              value={editAmount}
                              onChange={(e) => setEditAmount(e.target.value)}
                              className="w-24 px-2 py-1 text-right text-xs font-mono font-bold text-slate-900 bg-white border border-blue-900 rounded focus:outline-none tabular-nums"
                            />
                          ) : (
                            formatSoles(mov.amount)
                          )}
                        </td>
                        {isAdmin && (
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            {isEditing ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => commitEdit(mov)}
                                  title="Guardar cambios"
                                  className="p-1 text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  title="Cancelar edición"
                                  className="p-1 text-slate-500 hover:bg-slate-100 rounded cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => startEdit(mov)}
                                  title="Editar boleta, método o monto"
                                  className="p-1 text-slate-500 hover:text-blue-900 hover:bg-blue-50 rounded cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteInstallment(mov)}
                                  title="Eliminar abono"
                                  className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {untrackedDiff > 0 && (
            <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 flex items-center justify-between">
              <span>
                Saldo registrado directamente en cuadrícula sin boleta asignada:
              </span>
              <span className="font-mono font-bold tabular-nums">
                {formatSoles(untrackedDiff)}
              </span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
          {canAddPayment ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onAddNewPayment(student.id);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Registrar Nuevo Abono con Boleta
            </button>
          ) : (
            <span className="text-[11px] text-slate-500">
              Modo Solo Vista · Sin permisos de edición
            </span>
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};

