import React, { useMemo, useState } from 'react';
import {
  Check,
  FileImage,
  FileText,
  IdCard,
  Layers,
  Paperclip,
  Pencil,
  Phone,
  Plus,
  ReceiptText,
  Trash2,
  User,
  Users,
  X,
  ZoomIn,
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
import { getBranchLabel, getBranchLogo } from '../utils/branches';
import {
  getStudentCredit,
  getStudentDebt,
  getStudentTotalPaid,
} from '../utils/calculations';
import {
  StudentPhotoField,
  StudentPhotoViewerModal,
  useStudentPhoto,
} from './StudentPhotoComponents';

interface StudentAccountModalProps {
  isOpen: boolean;
  ownerId: string;
  student: StudentPaymentRow;
  year: number;
  monthIndex: MonthIndex;
  modality: Modality;
  daysInMonth: number;
  studentMovements: MovementRecord[];
  userRole: UserRole;
  onClose: () => void;
  onUpdateStudentContact: (
    dni: string,
    phone: string,
    categoryShift: string,
    guardianName: string
  ) => void;
  onSaveStudentPhoto?: (photoDraft: {
    dataUrl: string;
    sizeBytes: number;
  }) => Promise<string | null> | void;
  onDeleteStudentPhoto?: () => Promise<void> | void;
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
  ownerId,
  student,
  year,
  monthIndex,
  modality,
  daysInMonth,
  studentMovements,
  userRole,
  onClose,
  onUpdateStudentContact,
  onSaveStudentPhoto,
  onDeleteStudentPhoto,
  onUpdateInstallment,
  onDeleteInstallment,
  onAddNewPayment,
  onViewEvidence,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editReceipt, setEditReceipt] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editMethod, setEditMethod] = useState<PaymentMethod>('Efectivo');

  const [editingContact, setEditingContact] = useState(false);
  const [dniDraft, setDniDraft] = useState(student.dni ?? '');
  const [phoneDraft, setPhoneDraft] = useState(student.phone ?? '');
  const [categoryShiftDraft, setCategoryShiftDraft] = useState(
    student.categoryShift ?? ''
  );
  const [guardianNameDraft, setGuardianNameDraft] = useState(
    student.guardianName ?? ''
  );
  const [contactError, setContactError] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoOverride, setPhotoOverride] = useState<{
    url: string | null;
  } | null>(null);
  const [photoViewerOpen, setPhotoViewerOpen] = useState(false);

  const { photoDataUrl: fetchedPhotoUrl } = useStudentPhoto(
    ownerId,
    student.photoKey
  );
  const displayedPhotoUrl =
    photoOverride !== null ? photoOverride.url : fetchedPhotoUrl;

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

  const startContactEdit = () => {
    setDniDraft(student.dni ?? '');
    setPhoneDraft(student.phone ?? '');
    setCategoryShiftDraft(student.categoryShift ?? '');
    setGuardianNameDraft(student.guardianName ?? '');
    setContactError(null);
    setEditingContact(true);
  };

  const saveContactEdit = () => {
    const cleanDni = dniDraft.replace(/\D/g, '');
    const cleanPhone = phoneDraft.replace(/\D/g, '');
    if (cleanDni.length > 0 && cleanDni.length !== 8) {
      setContactError('El DNI debe tener 8 dígitos exactos.');
      return;
    }
    if (cleanPhone.length > 0 && cleanPhone.length !== 9) {
      setContactError('El Teléfono / WhatsApp debe tener 9 dígitos exactos.');
      return;
    }
    setContactError(null);
    onUpdateStudentContact(
      cleanDni,
      cleanPhone,
      categoryShiftDraft.trim().slice(0, 80),
      guardianNameDraft.trim().slice(0, 120)
    );
    setEditingContact(false);
  };

  const handlePhotoChange = async (
    next: { dataUrl: string; sizeBytes: number } | null
  ) => {
    if (!canAddPayment) return;
    setPhotoBusy(true);
    try {
      if (next) {
        if (onSaveStudentPhoto) {
          await onSaveStudentPhoto(next);
        }
        setPhotoOverride({ url: next.dataUrl });
      } else {
        if (onDeleteStudentPhoto) {
          await onDeleteStudentPhoto();
        }
        setPhotoOverride({ url: null });
      }
    } finally {
      setPhotoBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0B1F44]/60 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="student-account-title"
        className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-[#0B1F44] text-white flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            {getBranchLogo(student.branch) ? (
              <div className="w-10 h-10 rounded-lg bg-white p-0.5 flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
                <img
                  src={getBranchLogo(student.branch)!}
                  alt={`Escudo ${getBranchLabel(student.branch)}`}
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              <div className="w-9 h-9 rounded-lg bg-[#E03A24] text-white flex items-center justify-center shrink-0 shadow-xs">
                <ReceiptText className="w-4 h-4" />
              </div>
            )}
            <div className="min-w-0">
              <h3
                id="student-account-title"
                className="text-sm font-bold text-white truncate"
              >
                Estado de Cuenta y Boletas del Alumno
              </h3>
              <p className="text-xs text-blue-200 mt-0.5 truncate">
                <strong className="text-white">{student.fullName}</strong> ·{' '}
                {getBranchLabel(student.branch)} · {modality} · {MONTH_NAMES[monthIndex]} {year}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 text-blue-200 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Student Identification & WhatsApp Bar */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          {!editingContact ? (
            <>
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {displayedPhotoUrl ? (
                  <button
                    type="button"
                    onClick={() => setPhotoViewerOpen(true)}
                    title="Ver foto completa del alumno"
                    className="group relative w-11 h-11 rounded-xl overflow-hidden border border-slate-300 bg-white shrink-0 cursor-pointer shadow-xs"
                  >
                    <img
                      src={displayedPhotoUrl}
                      alt={`Foto de ${student.fullName}`}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/35 transition-colors flex items-center justify-center">
                      <ZoomIn className="w-3.5 h-3.5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                    </span>
                  </button>
                ) : (
                  <div className="w-11 h-11 rounded-xl bg-[#0B1F44]/10 text-[#0B1F44] border border-[#0B1F44]/20 flex items-center justify-center shrink-0">
                    <User className="w-5 h-5 opacity-75" />
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-700 font-mono tabular-nums min-w-0">
                  <span className="inline-flex items-center gap-1.5">
                    <IdCard className="w-3.5 h-3.5 text-[#0B1F44]" />
                    <span className="font-sans text-slate-500">DNI:</span>
                    <strong className="text-slate-900">
                      {student.dni || 'Sin registrar'}
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-emerald-700" />
                    <span className="font-sans text-slate-500">WhatsApp:</span>
                    {student.phone ? (
                      <a
                        href={`https://wa.me/51${student.phone}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-emerald-700 hover:text-emerald-900 underline underline-offset-2"
                      >
                        {student.phone}
                      </a>
                    ) : (
                      <strong className="text-slate-900">Sin registrar</strong>
                    )}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-sans">
                    <Layers className="w-3.5 h-3.5 text-blue-700" />
                    <span className="text-slate-500">Cat./Turno:</span>
                    <strong className="text-slate-900">
                      {student.categoryShift || 'Sin especificar'}
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-sans">
                    <Users className="w-3.5 h-3.5 text-slate-600" />
                    <span className="text-slate-500">Apoderado:</span>
                    <strong className="text-slate-900">
                      {student.guardianName || 'Sin registrar'}
                    </strong>
                  </span>
                </div>
              </div>
              {canAddPayment && (
                <button
                  type="button"
                  onClick={startContactEdit}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B1F44] hover:text-[#E03A24] transition-colors cursor-pointer shrink-0"
                >
                  <Pencil className="w-3 h-3" />
                  Editar datos / foto
                </button>
              )}
            </>
          ) : (
            <div className="w-full space-y-2.5">
              {onSaveStudentPhoto && (
                <StudentPhotoField
                  compact
                  studentName={student.fullName}
                  value={displayedPhotoUrl}
                  disabled={photoBusy}
                  onChange={(next) => void handlePhotoChange(next)}
                  onPreview={() => setPhotoViewerOpen(true)}
                />
              )}
              <div className="w-full flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-slate-600">DNI:</span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={8}
                  value={dniDraft}
                  onChange={(e) => {
                    setDniDraft(e.target.value.replace(/\D/g, '').slice(0, 8));
                    if (contactError) setContactError(null);
                  }}
                  placeholder="8 dígitos"
                  className="w-24 px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0B1F44]"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-slate-600">WhatsApp:</span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={9}
                  value={phoneDraft}
                  onChange={(e) => {
                    setPhoneDraft(e.target.value.replace(/\D/g, '').slice(0, 9));
                    if (contactError) setContactError(null);
                  }}
                  placeholder="9 dígitos"
                  className="w-28 px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0B1F44]"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-slate-600">Cat./Turno:</span>
                <input
                  type="text"
                  maxLength={80}
                  value={categoryShiftDraft}
                  onChange={(e) => setCategoryShiftDraft(e.target.value)}
                  placeholder="Ej. Sub-14 · Tarde"
                  className="w-36 px-2 py-1 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0B1F44]"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-slate-600">Apoderado:</span>
                <input
                  type="text"
                  maxLength={120}
                  value={guardianNameDraft}
                  onChange={(e) => setGuardianNameDraft(e.target.value)}
                  placeholder="Nombre del apoderado"
                  className="w-40 px-2 py-1 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0B1F44]"
                />
              </div>
              <button
                type="button"
                onClick={saveContactEdit}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md cursor-pointer"
              >
                <Check className="w-3 h-3" />
                Guardar
              </button>
              <button
                type="button"
                onClick={() => setEditingContact(false)}
                className="px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200 rounded-md cursor-pointer"
              >
                Cancelar
              </button>
              {contactError && (
                <span className="text-[11px] font-medium text-rose-700">
                  {contactError}
                </span>
              )}
              </div>
            </div>
          )}
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 px-5 py-4 border-b border-slate-200 bg-white">
          <div className="p-3.5 rounded-xl bg-gradient-to-br from-white to-blue-50/70 border border-blue-200 shadow-xs">
            <div className="text-[11px] font-semibold text-slate-500">
              Pensión Mensual
            </div>
            <div className="text-base sm:text-lg font-bold font-mono text-[#0B1F44] tabular-nums mt-0.5">
              {formatSoles(student.pension)}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-gradient-to-br from-white to-emerald-50/80 border border-emerald-300 shadow-xs">
            <div className="text-[11px] font-semibold text-emerald-800">
              Total Pagado
            </div>
            <div className="text-base sm:text-lg font-bold font-mono text-emerald-700 tabular-nums mt-0.5">
              {formatSoles(totalPaid)}
            </div>
          </div>

          <div
            className={`p-3.5 rounded-xl border shadow-xs ${
              debt > 0
                ? 'bg-gradient-to-br from-white to-rose-50/80 border-rose-300'
                : 'bg-gradient-to-br from-white to-emerald-50/60 border-emerald-300'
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
            <h4 className="text-xs font-bold text-slate-700 tracking-wide">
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
                <tr className="bg-[#0B1F44] text-white">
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

      <StudentPhotoViewerModal
        isOpen={photoViewerOpen}
        photoDataUrl={displayedPhotoUrl}
        studentName={student.fullName}
        onClose={() => setPhotoViewerOpen(false)}
      />
    </div>
  );
};

