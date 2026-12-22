import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Building2,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  History,
  IdCard,
  Layers,
  Loader2,
  MapPin,
  Phone,
  Plus,
  Search,
  Smartphone,
  Trash2,
  Upload,
  User,
  UserPlus,
  Users,
  Wallet,
  X,
  ZoomIn,
} from 'lucide-react';
import type {
  BranchFilter,
  BranchId,
  EvidenceDraft,
  Modality,
  MonthIndex,
  MovementRecord,
  PaymentMethod,
  StudentPaymentRow,
  YearLedgerData,
} from '../types/club';
import type { FirestoreStudentDoc } from '../data/firestoreService';
import {
  formatSoles,
  getDaysInMonth,
  getTodayDateString,
  MONTH_NAMES,
  parseIsoDateString,
  roundCurrency,
} from '../utils/calendar';
import {
  BRANCH_IDS,
  DEFAULT_BRANCH,
  getBranchBadgeClasses,
  getBranchLabel,
  getBranchShortLabel,
  sanitizeBranchId,
} from '../utils/branches';
import {
  buildGlobalStudentDirectory,
  filterStudentDirectory,
  findStudentEntryByDocId,
  findStudentEntryByExactDni,
  getTargetMonthStatus,
  isExactDniQuery,
  type StudentDirectoryEntry,
} from '../utils/studentDirectory';
import { EvidenceAttachmentInput } from './EvidenceComponents';
import {
  StudentPhotoField,
  StudentPhotoViewerModal,
  useStudentPhoto,
} from './StudentPhotoComponents';
import { compressStudentPhotoFile } from '../utils/studentPhoto';

const PAYMENT_METHODS: Array<{
  value: PaymentMethod;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: 'Efectivo', label: 'Efectivo', Icon: Banknote },
  { value: 'Yape', label: 'Yape', Icon: Smartphone },
  { value: 'Transferencia', label: 'Transferencia', Icon: Building2 },
];

interface PaymentMethodSelectorProps {
  value: PaymentMethod;
  onChange: (next: PaymentMethod) => void;
  accent?: 'slate' | 'emerald' | 'rose';
}

const PaymentMethodSelector: React.FC<PaymentMethodSelectorProps> = ({
  value,
  onChange,
  accent = 'emerald',
}) => {
  const activeClass =
    accent === 'rose'
      ? 'bg-rose-700 text-white border-rose-700 shadow-xs'
      : accent === 'slate'
      ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
      : 'bg-emerald-700 text-white border-emerald-700 shadow-xs';

  return (
    <div>
      <label className="block text-xs font-semibold text-slate-700 mb-1">
        Método de Pago *
      </label>
      <div className="grid grid-cols-3 gap-2">
        {PAYMENT_METHODS.map(({ value: pm, label, Icon }) => {
          const isSelected = value === pm;
          return (
            <button
              key={pm}
              type="button"
              onClick={() => onChange(pm)}
              aria-pressed={isSelected}
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                isSelected
                  ? activeClass
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

function openDateInputPicker(ref: React.RefObject<HTMLInputElement | null>) {
  const el = ref.current;
  if (!el) return;
  if (typeof el.showPicker === 'function') {
    try {
      el.showPicker();
      return;
    } catch {
      // Fallback
    }
  }
  el.focus();
  el.click();
}

const parseDateInput = parseIsoDateString;

interface AddStudentModalProps {
  isOpen: boolean;
  monthIndex: MonthIndex;
  year: number;
  daysInMonth: number;
  selectedBranch: BranchFilter;
  initialDni?: string;
  returnToPayment?: boolean;
  onClose: () => void;
  onAdd: (payload: {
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
  }) => void;
}

export const AddStudentModal: React.FC<AddStudentModalProps> = ({
  isOpen,
  monthIndex,
  year,
  selectedBranch,
  initialDni = '',
  returnToPayment = false,
  onClose,
  onAdd,
}) => {
  const [targetBranch, setTargetBranch] = useState<BranchId>(() =>
    selectedBranch === 'ALL' ? DEFAULT_BRANCH : selectedBranch
  );
  const [fullName, setFullName] = useState('');
  const [dni, setDni] = useState(() => initialDni.replace(/\D/g, '').slice(0, 8));
  const [phone, setPhone] = useState('');
  const [categoryShift, setCategoryShift] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [contactError, setContactError] = useState<string | null>(null);
  const [pension, setPension] = useState('13.00');
  const [addInitialPayment, setAddInitialPayment] = useState(false);
  const [initialDateStr, setInitialDateStr] = useState<string>(() =>
    getTodayDateString()
  );
  const [initialAmount, setInitialAmount] = useState('');
  const [initialReceiptNumber, setInitialReceiptNumber] = useState('');
  const [initialPaymentMethod, setInitialPaymentMethod] =
    useState<PaymentMethod>('Efectivo');
  const [initialEvidence, setInitialEvidence] = useState<EvidenceDraft | null>(null);
  const [photoDraft, setPhotoDraft] = useState<{
    dataUrl: string;
    sizeBytes: number;
  } | null>(null);
  const initialDateInputRef = useRef<HTMLInputElement>(null);

  const parsedInitialDate = useMemo(
    () => parseDateInput(initialDateStr),
    [initialDateStr]
  );
  const targetDaysInMonth = useMemo(
    () => getDaysInMonth(parsedInitialDate.year, parsedInitialDate.monthIndex),
    [parsedInitialDate.year, parsedInitialDate.monthIndex]
  );
  const safeInitialDay = Math.min(parsedInitialDate.day, targetDaysInMonth);

  if (!isOpen) return null;

  const effectiveBranch =
    selectedBranch === 'ALL' ? targetBranch : selectedBranch;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = fullName.trim();
    if (!trimmedName) return;

    const cleanDni = dni.replace(/\D/g, '');
    const cleanPhone = phone.replace(/\D/g, '');

    if (cleanDni.length > 0 && cleanDni.length !== 8) {
      setContactError('El DNI debe tener exactamente 8 dígitos numéricos.');
      return;
    }
    if (cleanPhone.length > 0 && cleanPhone.length !== 9) {
      setContactError('El Teléfono / WhatsApp debe tener exactamente 9 dígitos.');
      return;
    }
    setContactError(null);

    const parsedPension = parseFloat(pension.replace(',', '.'));
    const safePension =
      Number.isFinite(parsedPension) && parsedPension >= 0
        ? roundCurrency(parsedPension)
        : 0;

    const parsedInitAmt = parseFloat(initialAmount.replace(',', '.'));
    const hasInit =
      addInitialPayment && Number.isFinite(parsedInitAmt) && parsedInitAmt > 0;

    onAdd({
      targetBranch: effectiveBranch,
      boleta: '',
      fullName: trimmedName,
      dni: cleanDni,
      phone: cleanPhone,
      categoryShift: categoryShift.trim().slice(0, 80),
      guardianName: guardianName.trim().slice(0, 120),
      pension: safePension,
      initialYear: hasInit ? parsedInitialDate.year : undefined,
      initialMonthIndex: hasInit ? parsedInitialDate.monthIndex : undefined,
      initialDay: hasInit ? safeInitialDay : undefined,
      initialAmount: hasInit ? roundCurrency(parsedInitAmt) : undefined,
      initialReceiptNumber: hasInit ? initialReceiptNumber.trim() : undefined,
      initialPaymentMethod: hasInit ? initialPaymentMethod : undefined,
      initialEvidence: hasInit && initialEvidence ? initialEvidence : undefined,
      photoDraft: photoDraft ?? undefined,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0B1F44]/60 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-student-title"
        className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-md max-h-[92vh] overflow-hidden flex flex-col"
      >
        <div className="px-5 py-4 bg-[#0B1F44] text-white flex items-center justify-between shrink-0">
          <div>
            <h3 id="add-student-title" className="text-sm font-bold text-white">
              Agregar Alumno · {MONTH_NAMES[monthIndex]} {year}
            </h3>
            <p className="text-xs text-blue-200 mt-0.5">
              {getBranchLabel(effectiveBranch)} · Datos personales y pensión mensual
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 text-blue-200 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {selectedBranch === 'ALL' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Sede destino *
              </label>
              <div className="relative">
                <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={targetBranch}
                  onChange={(e) => setTargetBranch(e.target.value as BranchId)}
                  className="w-full pl-8 pr-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                >
                  {BRANCH_IDS.map((b) => (
                    <option key={b} value={b}>
                      {getBranchLabel(b)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nombre y Apellido del Alumno *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ej. Ariana Flores Mendoza"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1F44]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">
                  DNI (8 dígitos)
                </label>
                <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                  {dni.length}/8
                </span>
              </div>
              <div className="relative">
                <IdCard className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={8}
                  value={dni}
                  onChange={(e) => {
                    setDni(e.target.value.replace(/\D/g, '').slice(0, 8));
                    if (contactError) setContactError(null);
                  }}
                  placeholder="Ej. 74859632"
                  className="w-full pl-8 pr-2.5 py-2 text-xs font-mono font-medium border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1F44] tabular-nums"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Teléfono / WhatsApp
                </label>
                <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                  {phone.length}/9
                </span>
              </div>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={9}
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value.replace(/\D/g, '').slice(0, 9));
                    if (contactError) setContactError(null);
                  }}
                  placeholder="Ej. 987654321"
                  className="w-full pl-8 pr-2.5 py-2 text-xs font-mono font-medium border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1F44] tabular-nums"
                />
              </div>
            </div>
          </div>

          {contactError && (
            <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 font-medium">
              {contactError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Categoría / Turno
              </label>
              <div className="relative">
                <Layers className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  maxLength={80}
                  value={categoryShift}
                  onChange={(e) => setCategoryShift(e.target.value)}
                  placeholder="Ej. Sub-14 · Tarde"
                  className="w-full pl-8 pr-2.5 py-2 text-xs font-medium border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1F44]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Apoderado / Tutor
              </label>
              <div className="relative">
                <Users className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  maxLength={120}
                  value={guardianName}
                  onChange={(e) => setGuardianName(e.target.value)}
                  placeholder="Ej. María Mendoza"
                  className="w-full pl-8 pr-2.5 py-2 text-xs font-medium border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1F44]"
                />
              </div>
            </div>
          </div>

          <StudentPhotoField
            studentName={fullName.trim() || 'Nuevo alumno'}
            value={photoDraft?.dataUrl ?? null}
            onChange={setPhotoDraft}
          />

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Pensión Mensual (S/) *
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-slate-500">
                S/
              </span>
              <input
                type="number"
                step="any"
                min="0"
                required
                value={pension}
                onChange={(e) => setPension(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm font-mono font-semibold border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1F44] tabular-nums"
              />
            </div>
          </div>

          {!returnToPayment && (
          <div className="pt-1 border-t border-slate-100">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={addInitialPayment}
                onChange={(e) => setAddInitialPayment(e.target.checked)}
                className="rounded border-slate-300 text-slate-900"
              />
              Registrar un primer abono al guardar
            </label>

            {addInitialPayment && (
              <div className="mt-3 space-y-3 bg-slate-50 p-3.5 rounded-lg border border-slate-200">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-semibold text-slate-600">
                        Fecha del primer abono
                      </label>
                      <button
                        type="button"
                        onClick={() => setInitialDateStr(getTodayDateString())}
                        className="text-[10px] font-bold text-[#0B1F44] hover:text-[#E03A24] cursor-pointer"
                      >
                        Hoy
                      </button>
                    </div>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => openDateInputPicker(initialDateInputRef)}
                        aria-label="Abrir calendario del primer abono"
                        className="p-1 text-[#E03A24] hover:text-[#c8301c] absolute left-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                      </button>
                      <input
                        ref={initialDateInputRef}
                        type="date"
                        required={addInitialPayment}
                        value={initialDateStr}
                        onChange={(e) => setInitialDateStr(e.target.value)}
                        className="w-full pl-8 pr-2.5 py-1.5 text-xs font-mono font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-900 cursor-pointer"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Destino en tabla
                    </label>
                    <div className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-md tabular-nums">
                      {MONTH_NAMES[parsedInitialDate.monthIndex]} {parsedInitialDate.year} · Día {safeInitialDay}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Monto abonado (S/)
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={initialAmount}
                      onChange={(e) => setInitialAmount(e.target.value)}
                      placeholder="50.00"
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      N° de Boleta de este primer pago
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={initialReceiptNumber}
                      onChange={(e) => setInitialReceiptNumber(e.target.value)}
                      placeholder="Ej. Bol. 001-045"
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                    />
                  </div>
                </div>

                <PaymentMethodSelector
                  value={initialPaymentMethod}
                  onChange={setInitialPaymentMethod}
                  accent="slate"
                />

                <EvidenceAttachmentInput
                  value={initialEvidence}
                  onChange={setInitialEvidence}
                  compact
                />

                <p className="text-[11px] text-slate-500">
                  Se registrará automáticamente la hora exacta del abono al guardar.
                </p>
              </div>
            )}
          </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E03A24] hover:bg-[#C82E1A] rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {returnToPayment ? 'Guardar y Volver al Pago' : 'Guardar Alumno'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface ImportStudentsModalProps {
  isOpen: boolean;
  activeModality: 'ACADEMIA' | 'VACACIONES';
  targetYear: number;
  targetMonthIndex: MonthIndex;
  selectedBranch: BranchFilter;
  existingStudents: StudentPaymentRow[];
  yearsData: Record<number, YearLedgerData>;
  onClose: () => void;
  onImport: (
    studentsToImport: Array<{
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
}

export const ImportStudentsModal: React.FC<ImportStudentsModalProps> = ({
  isOpen,
  activeModality,
  targetYear,
  targetMonthIndex,
  selectedBranch,
  existingStudents,
  yearsData,
  onClose,
  onImport,
}) => {
  const [targetBranch, setTargetBranch] = useState<BranchId>(() =>
    selectedBranch === 'ALL' ? DEFAULT_BRANCH : selectedBranch
  );

  const effectiveTargetBranch =
    selectedBranch === 'ALL' ? targetBranch : selectedBranch;

  // Build list of available source months with students
  const availableSources = useMemo(() => {
    const list: Array<{
      year: number;
      monthIndex: MonthIndex;
      label: string;
      count: number;
      students: StudentPaymentRow[];
    }> = [];

    const sortedYears = Object.keys(yearsData)
      .map(Number)
      .sort((a, b) => b - a);

    for (const yr of sortedYears) {
      const yData = yearsData[yr];
      if (!yData) continue;
      for (let m = 11; m >= 0; m--) {
        if (yr === targetYear && m === targetMonthIndex) continue;
        const mLedger = yData[m];
        if (mLedger && mLedger.students.length > 0) {
          list.push({
            year: yr,
            monthIndex: m as MonthIndex,
            label: `${MONTH_NAMES[m]} ${yr}`,
            count: mLedger.students.length,
            students: mLedger.students,
          });
        }
      }
    }
    return list;
  }, [yearsData, targetYear, targetMonthIndex]);

  // Default to the immediate previous month if available, else first available
  const defaultSourceKey = useMemo(() => {
    const prevMonth = targetMonthIndex === 0 ? 11 : targetMonthIndex - 1;
    const prevYear = targetMonthIndex === 0 ? targetYear - 1 : targetYear;
    const exactPrev = availableSources.find(
      (s) => s.year === prevYear && s.monthIndex === prevMonth
    );
    const chosen = exactPrev ?? availableSources[0];
    return chosen ? `${chosen.year}-${chosen.monthIndex}` : '';
  }, [availableSources, targetMonthIndex, targetYear]);

  const [selectedSourceKey, setSelectedSourceKey] = useState<string>(defaultSourceKey);
  const [excludedIds, setExcludedIds] = useState<Set<string>>(new Set());

  if (!isOpen) return null;

  const activeKey = selectedSourceKey || defaultSourceKey;
  const activeSource = availableSources.find(
    (s) => `${s.year}-${s.monthIndex}` === activeKey
  );

  const existingInTargetBranch =
    selectedBranch === 'ALL'
      ? existingStudents.filter(
          (s) => sanitizeBranchId(s.branch) === effectiveTargetBranch
        )
      : existingStudents;

  const existingNameSet = new Set(
    existingInTargetBranch.map((s) => s.fullName.trim().toLowerCase())
  );

  const toggleStudent = (id: string) => {
    setExcludedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectableStudents =
    activeSource?.students.filter(
      (s) => !existingNameSet.has(s.fullName.trim().toLowerCase())
    ) ?? [];

  const selectedToImport = selectableStudents.filter((s) => !excludedIds.has(s.id));

  const handleImport = () => {
    if (selectedToImport.length === 0) return;
    onImport(
      selectedToImport.map((s) => ({
        fullName: s.fullName,
        dni: s.dni ?? '',
        phone: s.phone ?? '',
        categoryShift: s.categoryShift ?? '',
        guardianName: s.guardianName ?? '',
        photoKey: s.photoKey ?? '',
        pension: s.pension,
      })),
      effectiveTargetBranch
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0B1F44]/60 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-students-title"
        className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden"
      >
        <div className="px-5 py-4 bg-[#0B1F44] text-white flex items-center justify-between">
          <div>
            <h3 id="import-students-title" className="text-sm font-bold text-white">
              Importar Alumnos ({activeModality}) · {MONTH_NAMES[targetMonthIndex]} {targetYear}
            </h3>
            <p className="text-xs text-blue-200 mt-0.5">
              {getBranchLabel(effectiveTargetBranch)} · Copia nombres, DNI, WhatsApp y pensiones sin duplicar
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 text-blue-200 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {selectedBranch === 'ALL' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Sede destino para los alumnos importados *
              </label>
              <select
                value={targetBranch}
                onChange={(e) => {
                  setTargetBranch(e.target.value as BranchId);
                  setExcludedIds(new Set());
                }}
                className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
              >
                {BRANCH_IDS.map((b) => (
                  <option key={b} value={b}>
                    {getBranchLabel(b)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {availableSources.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500">
              No se encontraron otros meses con alumnos registrados para importar.
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mes de origen
                </label>
                <select
                  value={activeKey}
                  onChange={(e) => {
                    setSelectedSourceKey(e.target.value);
                    setExcludedIds(new Set());
                  }}
                  className="w-full px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                >
                  {availableSources.map((src) => (
                    <option
                      key={`${src.year}-${src.monthIndex}`}
                      value={`${src.year}-${src.monthIndex}`}
                    >
                      {src.label} ({src.count} alumnos)
                    </option>
                  ))}
                </select>
              </div>

              {activeSource && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">
                      Lista disponible ({selectedToImport.length} seleccionados)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (excludedIds.size === 0) {
                          setExcludedIds(new Set(selectableStudents.map((s) => s.id)));
                        } else {
                          setExcludedIds(new Set());
                        }
                      }}
                      className="text-blue-900 font-medium hover:underline cursor-pointer"
                    >
                      {excludedIds.size === 0 ? 'Deseleccionar todos' : 'Seleccionar todos'}
                    </button>
                  </div>

                  <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                    {activeSource.students.map((stu) => {
                      const alreadyExists = existingNameSet.has(
                        stu.fullName.trim().toLowerCase()
                      );
                      const isChecked = !alreadyExists && !excludedIds.has(stu.id);

                      return (
                        <label
                          key={stu.id}
                          className={`px-3 py-2 flex items-center justify-between text-xs ${
                            alreadyExists
                              ? 'bg-slate-50 text-slate-400 cursor-not-allowed'
                              : 'hover:bg-slate-50 cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              disabled={alreadyExists}
                              checked={isChecked}
                              onChange={() => toggleStudent(stu.id)}
                              className="rounded border-slate-300"
                            />
                            <span className="truncate font-medium text-slate-800">
                              {stu.fullName}
                            </span>
                            {selectedBranch === 'ALL' && stu.branch && (
                              <span
                                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border shrink-0 ${getBranchBadgeClasses(
                                  stu.branch
                                )}`}
                              >
                                {getBranchShortLabel(stu.branch)}
                              </span>
                            )}
                            {alreadyExists && (
                              <span className="text-[11px] text-slate-400 shrink-0">
                                (Ya inscrito)
                              </span>
                            )}
                          </div>
                          <span className="font-mono font-semibold text-slate-600 tabular-nums shrink-0 ml-2">
                            {formatSoles(stu.pension)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={selectedToImport.length === 0}
              onClick={handleImport}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E03A24] hover:bg-[#C82E1A] disabled:opacity-50 rounded-lg shadow-xs cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Importar ({selectedToImport.length})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface AddExpenseModalProps {
  isOpen: boolean;
  monthIndex: MonthIndex;
  year: number;
  selectedBranch: BranchFilter;
  onClose: () => void;
  onAdd: (payload: {
    targetBranch: BranchId;
    targetYear: number;
    targetMonthIndex: MonthIndex;
    day: number;
    concept: string;
    amount?: number;
    paymentMethod: PaymentMethod;
  }) => void;
}

export const AddExpenseModal: React.FC<AddExpenseModalProps> = ({
  isOpen,
  monthIndex,
  year,
  selectedBranch,
  onClose,
  onAdd,
}) => {
  const [targetBranch, setTargetBranch] = useState<BranchId>(() =>
    selectedBranch === 'ALL' ? DEFAULT_BRANCH : selectedBranch
  );
  const [concept, setConcept] = useState('');
  const [dateStr, setDateStr] = useState<string>(() => getTodayDateString());
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Efectivo');
  const expenseDateInputRef = useRef<HTMLInputElement>(null);

  const parsedDate = useMemo(() => parseDateInput(dateStr), [dateStr]);

  const targetDaysInMonth = useMemo(
    () => getDaysInMonth(parsedDate.year, parsedDate.monthIndex),
    [parsedDate.year, parsedDate.monthIndex]
  );
  const safeDay = Math.min(parsedDate.day, targetDaysInMonth);

  if (!isOpen) return null;

  const effectiveBranch =
    selectedBranch === 'ALL' ? targetBranch : selectedBranch;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = concept.trim();
    if (!trimmed) return;

    const parsedAmt = parseFloat(amount.replace(',', '.'));
    const hasAmount = Number.isFinite(parsedAmt) && parsedAmt > 0;

    onAdd({
      targetBranch: effectiveBranch,
      targetYear: parsedDate.year,
      targetMonthIndex: parsedDate.monthIndex,
      day: safeDay,
      concept: trimmed,
      amount: hasAmount ? roundCurrency(parsedAmt) : undefined,
      paymentMethod,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0B1F44]/60 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-expense-title"
        className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] overflow-hidden flex flex-col"
      >
        <div className="px-5 py-4 bg-gradient-to-r from-[#0B1F44] to-rose-900 text-white flex items-center justify-between shrink-0">
          <div>
            <h3 id="add-expense-title" className="text-sm font-bold text-white">
              Registrar Egreso · {MONTH_NAMES[monthIndex]} {year}
            </h3>
            <p className="text-xs text-rose-100 mt-0.5">
              {getBranchLabel(effectiveBranch)} · Día {safeDay} de {MONTH_NAMES[parsedDate.monthIndex]}{' '}
              {parsedDate.year}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 text-rose-100 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {selectedBranch === 'ALL' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Sede destino del gasto *
              </label>
              <div className="relative">
                <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={targetBranch}
                  onChange={(e) => setTargetBranch(e.target.value as BranchId)}
                  className="w-full pl-8 pr-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-rose-700"
                >
                  {BRANCH_IDS.map((b) => (
                    <option key={b} value={b}>
                      {getBranchLabel(b)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Fecha del gasto
                </label>
                <button
                  type="button"
                  onClick={() => setDateStr(getTodayDateString())}
                  className="text-[11px] font-bold text-[#0B1F44] hover:text-rose-700 cursor-pointer"
                >
                  Hoy
                </button>
              </div>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => openDateInputPicker(expenseDateInputRef)}
                  aria-label="Abrir calendario de fecha del gasto"
                  className="p-1 text-rose-700 hover:text-rose-900 absolute left-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5" />
                </button>
                <input
                  ref={expenseDateInputRef}
                  type="date"
                  required
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 text-xs font-mono font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-rose-700 cursor-pointer"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Destino en tabla
              </label>
              <div className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-lg tabular-nums">
                {MONTH_NAMES[parsedDate.monthIndex]} {parsedDate.year} · Día {safeDay}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Concepto / Descripción del Gasto *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={concept}
              onChange={(e) => setConcept(e.target.value)}
              placeholder="Ej. Alquiler de losa deportiva o compra de balones"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-rose-700"
            />
          </div>

          <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Monto (S/) (opcional)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-slate-500">
                  S/
                </span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full pl-9 pr-3 py-2 text-sm font-mono font-bold text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-rose-700 tabular-nums"
                />
              </div>
            </div>

            <PaymentMethodSelector
              value={paymentMethod}
              onChange={setPaymentMethod}
              accent="rose"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-lg cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              Registrar Egreso
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface RegisterPaymentModalProps {
  isOpen: boolean;
  workspaceOwnerId: string;
  activeYear: number;
  activeMonthIndex: MonthIndex;
  activeModality: Modality;
  selectedBranch: BranchFilter;
  allStudentDocs: FirestoreStudentDoc[];
  allMovements: MovementRecord[];
  initialStudentId?: string;
  initialStudentOverride?: StudentDirectoryEntry | null;
  initialDateStr?: string;
  onClose: () => void;
  onRequestCreateStudent?: (prefillDni: string, currentDateStr: string) => void;
  onSaveStudentPhoto?: (params: {
    targetBranch: BranchId;
    dni: string;
    docIds: string[];
    currentPhotoKey: string;
    dataUrl: string;
    sizeBytes: number;
  }) => Promise<string | null> | void;
  onDeleteStudentPhoto?: (params: {
    docIds: string[];
    currentPhotoKey: string;
  }) => Promise<void> | void;
  onSavePayment: (payload: {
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
}

export const RegisterPaymentModal: React.FC<RegisterPaymentModalProps> = ({
  isOpen,
  workspaceOwnerId,
  activeModality,
  selectedBranch,
  allStudentDocs,
  allMovements,
  initialStudentId,
  initialStudentOverride,
  initialDateStr,
  onClose,
  onRequestCreateStudent,
  onSaveStudentPhoto,
  onDeleteStudentPhoto,
  onSavePayment,
}) => {
  const [dateStr, setDateStr] = useState<string>(
    () => initialDateStr || getTodayDateString()
  );

  // Global club student directory (all months, years, modalities, and permitted branches)
  const directory = useMemo(() => {
    const built = buildGlobalStudentDirectory(allStudentDocs, allMovements);
    if (
      initialStudentOverride &&
      !built.some(
        (e) =>
          e.key === initialStudentOverride.key ||
          e.latestDocId === initialStudentOverride.latestDocId ||
          (initialStudentOverride.dni && e.dni === initialStudentOverride.dni)
      )
    ) {
      return [initialStudentOverride, ...built];
    }
    return built;
  }, [allStudentDocs, allMovements, initialStudentOverride]);

  const initialMatch = useMemo(() => {
    if (initialStudentOverride) return initialStudentOverride;
    return findStudentEntryByDocId(directory, initialStudentId);
  }, [directory, initialStudentId, initialStudentOverride]);

  const [studentSearch, setStudentSearch] = useState(
    () => initialStudentOverride?.dni || ''
  );
  const [selectedKey, setSelectedKey] = useState<string>(
    () => initialMatch?.key ?? ''
  );
  const [autoMatchedByDni, setAutoMatchedByDni] = useState(false);

  const parsedDate = useMemo(() => parseDateInput(dateStr), [dateStr]);
  const targetDaysInMonth = useMemo(
    () => getDaysInMonth(parsedDate.year, parsedDate.monthIndex),
    [parsedDate.year, parsedDate.monthIndex]
  );
  const safeDay = Math.min(parsedDate.day, targetDaysInMonth);

  const computeSuggestedAmount = (
    entry: StudentDirectoryEntry | null,
    targetDateStr: string
  ): { value: string; isAuto: boolean } => {
    if (!entry) return { value: '', isAuto: false };
    const p = parseDateInput(targetDateStr);
    const dim = getDaysInMonth(p.year, p.monthIndex);
    const d = Math.min(p.day, dim);
    const status = getTargetMonthStatus(
      entry,
      p.year,
      p.monthIndex,
      sanitizeBranchId(entry.branch),
      activeModality,
      d
    );
    if (status.isFullyPaid) {
      return { value: '', isAuto: false };
    }
    if (status.debt > 0) {
      return { value: status.debt.toFixed(2), isAuto: true };
    }
    if (entry.usualPension > 0) {
      return { value: entry.usualPension.toFixed(2), isAuto: true };
    }
    return { value: '', isAuto: false };
  };

  const initialSuggestion = useMemo(
    () => computeSuggestedAmount(initialMatch, initialDateStr || getTodayDateString()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [amountStr, setAmountStr] = useState<string>(() => initialSuggestion.value);
  const [amountIsAuto, setAmountIsAuto] = useState<boolean>(() => initialSuggestion.isAuto);
  const [receiptNumber, setReceiptNumber] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Efectivo');
  const [evidence, setEvidence] = useState<EvidenceDraft | null>(null);
  const [quickPhotoBusy, setQuickPhotoBusy] = useState(false);
  const [quickPhotoError, setQuickPhotoError] = useState<string | null>(null);
  const [photoViewerOpen, setPhotoViewerOpen] = useState(false);
  const [photoOverrides, setPhotoOverrides] = useState<
    Record<string, { key: string; url: string | null }>
  >({});
  const paymentDateInputRef = useRef<HTMLInputElement>(null);
  const amountInputRef = useRef<HTMLInputElement>(null);
  const quickPhotoUploadRef = useRef<HTMLInputElement>(null);
  const quickPhotoCameraRef = useRef<HTMLInputElement>(null);

  const filteredDirectory = useMemo(
    () => filterStudentDirectory(directory, studentSearch),
    [directory, studentSearch]
  );

  const selectedEntry = useMemo(() => {
    if (selectedKey) {
      const byKey = directory.find((e) => e.key === selectedKey);
      if (byKey) return byKey;
    }
    if (initialStudentOverride && !studentSearch.trim()) {
      return initialStudentOverride;
    }
    if (initialStudentId && !studentSearch.trim()) {
      return findStudentEntryByDocId(directory, initialStudentId);
    }
    return null;
  }, [directory, selectedKey, initialStudentOverride, initialStudentId, studentSearch]);

  const activePhotoOverride = selectedEntry
    ? photoOverrides[selectedEntry.key]
    : undefined;
  const effectivePhotoKey =
    activePhotoOverride?.key ?? selectedEntry?.photoKey ?? '';
  const { photoDataUrl: fetchedPhotoUrl, loading: photoLoading } = useStudentPhoto(
    workspaceOwnerId,
    effectivePhotoKey
  );
  const displayedPhotoUrl =
    activePhotoOverride !== undefined ? activePhotoOverride.url : fetchedPhotoUrl;

  const trimmedQuery = studentSearch.trim();
  const isFullDniTyped = isExactDniQuery(trimmedQuery);
  const exactDniMatch = useMemo(
    () => (isFullDniTyped ? findStudentEntryByExactDni(directory, trimmedQuery) : null),
    [directory, isFullDniTyped, trimmedQuery]
  );
  const isDniNotFound = isFullDniTyped && !exactDniMatch;

  if (!isOpen) return null;

  const resolvedBranch: BranchId = selectedEntry
    ? sanitizeBranchId(selectedEntry.branch)
    : selectedBranch === 'ALL'
    ? DEFAULT_BRANCH
    : selectedBranch;

  const targetStatus = selectedEntry
    ? getTargetMonthStatus(
        selectedEntry,
        parsedDate.year,
        parsedDate.monthIndex,
        resolvedBranch,
        activeModality,
        safeDay
      )
    : null;

  const parsedInputAmount = parseFloat(amountStr.replace(',', '.'));
  const validAmount =
    Number.isFinite(parsedInputAmount) && parsedInputAmount > 0
      ? roundCurrency(parsedInputAmount)
      : 0;

  const applySelection = (
    entry: StudentDirectoryEntry,
    viaDniAuto = false,
    nextDateStr = dateStr
  ) => {
    setSelectedKey(entry.key);
    setAutoMatchedByDni(viaDniAuto);
    const suggestion = computeSuggestedAmount(entry, nextDateStr);
    setAmountStr(suggestion.value);
    setAmountIsAuto(suggestion.isAuto);
    window.setTimeout(() => {
      amountInputRef.current?.focus();
    }, 30);
  };

  const handleSearchChange = (rawValue: string) => {
    setStudentSearch(rawValue);
    const clean = rawValue.trim();

    if (!clean) {
      setSelectedKey('');
      setAutoMatchedByDni(false);
      setAmountStr('');
      setAmountIsAuto(false);
      return;
    }

    if (isExactDniQuery(clean)) {
      const match = findStudentEntryByExactDni(directory, clean);
      if (match) {
        applySelection(match, true);
      } else {
        setSelectedKey('');
        setAutoMatchedByDni(false);
        setAmountStr('');
        setAmountIsAuto(false);
      }
      return;
    }

    if (autoMatchedByDni) {
      setAutoMatchedByDni(false);
    }
  };

  const handleDateChange = (nextDateStr: string) => {
    setDateStr(nextDateStr);
    if (selectedEntry && amountIsAuto) {
      const suggestion = computeSuggestedAmount(selectedEntry, nextDateStr);
      setAmountStr(suggestion.value);
      setAmountIsAuto(suggestion.isAuto);
    }
  };

  const handleClearSearch = () => {
    setStudentSearch('');
    setSelectedKey('');
    setAutoMatchedByDni(false);
    setAmountStr('');
    setAmountIsAuto(false);
  };

  const handleAutocompleteDebt = () => {
    if (!targetStatus) return;
    if (targetStatus.debt > 0) {
      setAmountStr(targetStatus.debt.toFixed(2));
      setAmountIsAuto(false);
    } else if (selectedEntry && selectedEntry.usualPension > 0) {
      setAmountStr(selectedEntry.usualPension.toFixed(2));
      setAmountIsAuto(false);
    }
  };

  const handleQuickPhotoFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedEntry || !onSaveStudentPhoto) return;

    setQuickPhotoBusy(true);
    setQuickPhotoError(null);
    try {
      const compressed = await compressStudentPhotoFile(file);
      const savedKey =
        (await onSaveStudentPhoto({
          targetBranch: resolvedBranch,
          dni: selectedEntry.dni,
          docIds: Array.from(selectedEntry.recordIds),
          currentPhotoKey: effectivePhotoKey,
          dataUrl: compressed.dataUrl,
          sizeBytes: compressed.sizeBytes,
        })) ?? effectivePhotoKey;
      setPhotoOverrides((prev) => ({
        ...prev,
        [selectedEntry.key]: { key: savedKey, url: compressed.dataUrl },
      }));
    } catch (err) {
      setQuickPhotoError(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar la foto del alumno.'
      );
    } finally {
      setQuickPhotoBusy(false);
    }
  };

  const handleQuickPhotoDelete = async () => {
    if (!selectedEntry || !onDeleteStudentPhoto) return;
    setQuickPhotoBusy(true);
    setQuickPhotoError(null);
    try {
      await onDeleteStudentPhoto({
        docIds: Array.from(selectedEntry.recordIds),
        currentPhotoKey: effectivePhotoKey,
      });
      setPhotoOverrides((prev) => ({
        ...prev,
        [selectedEntry.key]: { key: '', url: null },
      }));
    } catch (err) {
      setQuickPhotoError(
        err instanceof Error
          ? err.message
          : 'No se pudo eliminar la foto del alumno.'
      );
    } finally {
      setQuickPhotoBusy(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEntry || !targetStatus || validAmount <= 0) return;

    onSavePayment({
      targetBranch: resolvedBranch,
      targetYear: parsedDate.year,
      targetMonthIndex: parsedDate.monthIndex,
      day: safeDay,
      studentId: targetStatus.existingDoc?.id,
      studentName: selectedEntry.fullName,
      dni: selectedEntry.dni,
      phone: selectedEntry.phone,
      categoryShift: selectedEntry.categoryShift,
      guardianName: selectedEntry.guardianName,
      photoKey: effectivePhotoKey,
      pension: targetStatus.pension,
      amount: validAmount,
      receiptNumber: receiptNumber.trim(),
      paymentMethod,
      evidence: evidence ?? undefined,
    });
    onClose();
  };

  const isFromDifferentPeriodOrScope = Boolean(
    selectedEntry &&
      targetStatus &&
      !targetStatus.existsInTargetMonth
  );

  return (
    <div className="fixed inset-0 z-50 bg-[#0B1F44]/60 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="register-payment-title"
        className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-xl max-h-[92vh] overflow-hidden flex flex-col"
      >
        <div className="px-5 py-4 bg-gradient-to-r from-[#0B1F44] to-emerald-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Wallet className="w-4 h-4" />
            </div>
            <div>
              <h3
                id="register-payment-title"
                className="text-sm font-bold text-white"
              >
                Registrar Pago Rápido / Abono
              </h3>
              <p className="text-xs text-emerald-100 mt-0.5">
                {getBranchLabel(resolvedBranch)} · {activeModality} · Día {safeDay} de{' '}
                {MONTH_NAMES[parsedDate.monthIndex]} {parsedDate.year}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 text-emerald-100 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {/* Date Picker */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Fecha de pago
                </label>
                <button
                  type="button"
                  onClick={() => handleDateChange(getTodayDateString())}
                  className="text-[11px] font-bold text-[#0B1F44] hover:text-emerald-700 cursor-pointer"
                >
                  Hoy
                </button>
              </div>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => openDateInputPicker(paymentDateInputRef)}
                  aria-label="Abrir calendario de fecha de pago"
                  className="p-1 text-emerald-700 hover:text-emerald-900 absolute left-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5" />
                </button>
                <input
                  ref={paymentDateInputRef}
                  type="date"
                  required
                  value={dateStr}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 text-xs font-mono font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700 cursor-pointer"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Destino en tabla
              </label>
              <div className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-lg tabular-nums">
                {MONTH_NAMES[parsedDate.monthIndex]} {parsedDate.year} · Día {safeDay} ({activeModality})
              </div>
            </div>
          </div>

          {/* Global Student Directory Search */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-xs font-semibold text-slate-700">
                Directorio General del Club ({directory.length}{' '}
                {directory.length === 1 ? 'alumno' : 'alumnos'})
              </label>
              {selectedEntry && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedKey('');
                    setAutoMatchedByDni(false);
                  }}
                  className="text-[11px] font-semibold text-[#0B1F44] hover:text-emerald-700 underline underline-offset-2 cursor-pointer"
                >
                  Cambiar alumno
                </button>
              )}
            </div>

            <div className="relative mb-2">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                autoFocus={!initialStudentId && !initialStudentOverride}
                value={studentSearch}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Buscar por DNI (8 dígitos) o nombre del alumno..."
                className={`w-full pl-8 pr-8 py-2 text-xs bg-white border rounded-lg focus:outline-none transition-colors ${
                  autoMatchedByDni
                    ? 'border-emerald-500 ring-1 ring-emerald-200'
                    : isDniNotFound
                    ? 'border-amber-400 ring-1 ring-amber-200'
                    : 'border-slate-300 focus:border-emerald-700'
                }`}
              />
              {studentSearch && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  aria-label="Limpiar búsqueda"
                  className="p-1 text-slate-400 hover:text-slate-700 absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {autoMatchedByDni && selectedEntry && (
              <div className="mb-2 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Alumno encontrado y seleccionado automáticamente por DNI exacto.</span>
              </div>
            )}

            {/* Case: 8-digit DNI typed and NOT found */}
            {isDniNotFound ? (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-center space-y-2.5">
                <div className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-amber-100 text-amber-700">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-amber-950">
                    DNI <span className="font-mono">{trimmedQuery}</span> no encontrado
                  </p>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    No existe ningún alumno registrado con este DNI en el directorio general del club.
                  </p>
                </div>
                {onRequestCreateStudent && (
                  <button
                    type="button"
                    onClick={() => onRequestCreateStudent(trimmedQuery, dateStr)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#E03A24] hover:bg-[#C82E1A] rounded-lg shadow-xs cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Registrar nuevo alumno con este DNI
                  </button>
                )}
              </div>
            ) : !selectedEntry ? (
              directory.length === 0 ? (
                <div className="p-4 text-center space-y-2.5 border border-slate-200 rounded-lg bg-slate-50">
                  <p className="text-xs text-slate-600">
                    Aún no hay alumnos registrados en el directorio del club.
                  </p>
                  {onRequestCreateStudent && (
                    <button
                      type="button"
                      onClick={() =>
                        onRequestCreateStudent(
                          /^\d+$/.test(trimmedQuery) ? trimmedQuery.slice(0, 8) : '',
                          dateStr
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#E03A24] hover:bg-[#C82E1A] rounded-lg cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Registrar nuevo alumno
                    </button>
                  )}
                </div>
              ) : (
                <div className="border border-slate-200 rounded-lg max-h-44 overflow-y-auto divide-y divide-slate-100">
                  {filteredDirectory.length === 0 ? (
                    <div className="p-4 text-center space-y-2">
                      <p className="text-xs text-slate-500">
                        No se encontraron alumnos con "{studentSearch}".
                      </p>
                      {onRequestCreateStudent && (
                        <button
                          type="button"
                          onClick={() =>
                            onRequestCreateStudent(
                              /^\d+$/.test(trimmedQuery) ? trimmedQuery.slice(0, 8) : '',
                              dateStr
                            )
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#E03A24] bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Registrar nuevo alumno
                        </button>
                      )}
                    </div>
                  ) : (
                    filteredDirectory.map((entry) => {
                      const status = getTargetMonthStatus(
                        entry,
                        parsedDate.year,
                        parsedDate.monthIndex,
                        sanitizeBranchId(entry.branch),
                        activeModality,
                        safeDay
                      );
                      return (
                        <button
                          key={entry.key}
                          type="button"
                          onClick={() => applySelection(entry, false)}
                          className="w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs hover:bg-emerald-50/60 text-slate-800 transition-colors cursor-pointer"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-slate-900 truncate">
                                {entry.fullName}
                              </span>
                              <span
                                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border shrink-0 ${getBranchBadgeClasses(
                                  entry.branch
                                )}`}
                              >
                                {getBranchShortLabel(entry.branch)}
                              </span>
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                                {entry.modality}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-slate-500 font-mono">
                              <span>
                                DNI: {entry.dni || 'Sin registrar'}
                              </span>
                              {!status.existsInTargetMonth && (
                                <span className="font-sans text-sky-700">
                                  · Últ.: {MONTH_NAMES[entry.latestMonthIndex]} {entry.latestYear}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="text-right font-mono tabular-nums shrink-0 text-[11px]">
                            {status.existsInTargetMonth ? (
                              status.debt > 0 ? (
                                <span className="text-rose-700 font-bold">
                                  Debe {formatSoles(status.debt)}
                                </span>
                              ) : (
                                <span className="text-emerald-700 font-bold">
                                  Al día
                                </span>
                              )
                            ) : (
                              <span className="text-sky-700 font-semibold">
                                Pensión {formatSoles(entry.usualPension)}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              )
            ) : null}
          </div>

          {/* Selected Student Complete Summary Card + Payment Form */}
          {selectedEntry && targetStatus && (
            <div className="space-y-3">
              {/* Ficha Resumen del Alumno */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
                <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-2.5">
                  <div className="flex items-start gap-3 min-w-0">
                    {displayedPhotoUrl ? (
                      <button
                        type="button"
                        onClick={() => setPhotoViewerOpen(true)}
                        title="Haz clic para ver la foto completa"
                        className="group relative w-12 h-12 rounded-xl overflow-hidden border border-slate-300 bg-white shrink-0 cursor-pointer shadow-xs"
                      >
                        <img
                          src={displayedPhotoUrl}
                          alt={`Foto de ${selectedEntry.fullName}`}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/35 transition-colors flex items-center justify-center">
                          <ZoomIn className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                        </span>
                      </button>
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-[#0B1F44] text-white flex items-center justify-center shrink-0 shadow-xs">
                        {photoLoading || quickPhotoBusy ? (
                          <Loader2 className="w-5 h-5 animate-spin text-blue-200" />
                        ) : (
                          <User className="w-5 h-5" />
                        )}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h4 className="text-xs sm:text-sm font-bold text-[#0B1F44] truncate">
                        {selectedEntry.fullName}
                      </h4>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${getBranchBadgeClasses(
                            resolvedBranch
                          )}`}
                        >
                          {getBranchLabel(resolvedBranch)}
                        </span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-[#0B1F44] border border-blue-200">
                          {selectedEntry.modality}
                        </span>
                      </div>

                      {onSaveStudentPhoto && (
                        <div className="flex flex-wrap items-center gap-2 mt-1.5">
                          <button
                            type="button"
                            disabled={quickPhotoBusy}
                            onClick={() => quickPhotoUploadRef.current?.click()}
                            className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#0B1F44] hover:text-[#E03A24] disabled:opacity-50 cursor-pointer transition-colors"
                          >
                            <Upload className="w-3 h-3" />
                            <span>{displayedPhotoUrl ? 'Cambiar foto' : 'Subir foto'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={quickPhotoBusy}
                            onClick={() => quickPhotoCameraRef.current?.click()}
                            className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 hover:text-emerald-900 disabled:opacity-50 cursor-pointer transition-colors"
                          >
                            <Camera className="w-3 h-3" />
                            <span>Tomar</span>
                          </button>
                          {displayedPhotoUrl && onDeleteStudentPhoto && (
                            <button
                              type="button"
                              disabled={quickPhotoBusy}
                              onClick={() => void handleQuickPhotoDelete()}
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-600 hover:text-rose-800 disabled:opacity-50 cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Quitar</span>
                            </button>
                          )}
                          <input
                            ref={quickPhotoUploadRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif"
                            onChange={handleQuickPhotoFile}
                            className="hidden"
                          />
                          <input
                            ref={quickPhotoCameraRef}
                            type="file"
                            accept="image/*"
                            capture="user"
                            onChange={handleQuickPhotoFile}
                            className="hidden"
                          />
                        </div>
                      )}

                      {quickPhotoError && (
                        <p className="text-[10px] font-medium text-rose-700 mt-1">
                          {quickPhotoError}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="text-[10px] font-sans text-slate-500">
                      Pensión habitual
                    </div>
                    <div className="text-xs font-bold text-[#0B1F44]">
                      {formatSoles(targetStatus.pension)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                    <div className="text-[10px] text-slate-400 flex items-center gap-1">
                      <IdCard className="w-3 h-3" />
                      DNI
                    </div>
                    <div className="font-mono font-semibold text-slate-800 mt-0.5 truncate">
                      {selectedEntry.dni || 'Sin registrar'}
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                    <div className="text-[10px] text-slate-400 flex items-center gap-1">
                      <Layers className="w-3 h-3" />
                      Categoría / Turno
                    </div>
                    <div className="font-semibold text-slate-800 mt-0.5 truncate">
                      {selectedEntry.categoryShift || 'Sin especificar'}
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                    <div className="text-[10px] text-slate-400 flex items-center gap-1">
                      <Users className="w-3 h-3" />
                      Apoderado
                    </div>
                    <div className="font-semibold text-slate-800 mt-0.5 truncate">
                      {selectedEntry.guardianName || 'Sin registrar'}
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                    <div className="text-[10px] text-slate-400 flex items-center gap-1">
                      <Phone className="w-3 h-3 text-emerald-600" />
                      Teléfono
                    </div>
                    {selectedEntry.phone ? (
                      <a
                        href={`https://wa.me/51${selectedEntry.phone}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono font-bold text-emerald-700 hover:text-emerald-900 underline underline-offset-2 mt-0.5 block truncate"
                      >
                        {selectedEntry.phone}
                      </a>
                    ) : (
                      <div className="font-semibold text-slate-500 mt-0.5 truncate">
                        Sin registrar
                      </div>
                    )}
                  </div>
                </div>

                {/* Target Month Status + Last Recorded Payment */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 text-[11px]">
                  <div className="flex items-center gap-3 font-mono tabular-nums">
                    <span className="text-slate-600">
                      Pagado ({MONTH_NAMES[parsedDate.monthIndex]}):{' '}
                      <strong className="text-emerald-700">
                        {formatSoles(targetStatus.paid)}
                      </strong>
                    </span>
                    <span
                      className={
                        targetStatus.debt > 0
                          ? 'text-rose-700 font-bold'
                          : 'text-emerald-700 font-bold'
                      }
                    >
                      {targetStatus.debt > 0
                        ? `Adeuda: ${formatSoles(targetStatus.debt)}`
                        : 'Al día'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-slate-600">
                    <History className="w-3 h-3 text-slate-400 shrink-0" />
                    {selectedEntry.lastPayment ? (
                      <span className="truncate">
                        Último pago:{' '}
                        <strong className="font-mono text-slate-800">
                          {selectedEntry.lastPayment.dateLabel}
                        </strong>{' '}
                        ·{' '}
                        <strong className="font-mono text-emerald-700">
                          {formatSoles(selectedEntry.lastPayment.amount)}
                        </strong>
                        {selectedEntry.lastPayment.paymentMethod
                          ? ` (${selectedEntry.lastPayment.paymentMethod})`
                          : ''}
                        {selectedEntry.lastPayment.receiptNumber
                          ? ` · ${selectedEntry.lastPayment.receiptNumber}`
                          : ''}
                      </span>
                    ) : (
                      <span>Sin pagos previos registrados</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Cross-month notice */}
              {isFromDifferentPeriodOrScope && (
                <div className="px-3 py-2 rounded-lg bg-sky-50 border border-sky-200 text-[11px] text-sky-900">
                  Este alumno figura registrado en{' '}
                  <strong>
                    {MONTH_NAMES[selectedEntry.latestMonthIndex]} {selectedEntry.latestYear}
                  </strong>{' '}
                  ({selectedEntry.modality}). Al guardar se creará su ficha en{' '}
                  <strong>
                    {MONTH_NAMES[parsedDate.monthIndex]} {parsedDate.year} ({activeModality})
                  </strong>{' '}
                  conservando todos sus datos sin volver a inscribirlo.
                </div>
              )}

              {/* Duplicate Payment Guard Alert */}
              {targetStatus.isFullyPaid && (
                <div className="px-3 py-2.5 rounded-lg bg-amber-50 border border-amber-300 flex items-start gap-2 text-[11px] text-amber-950">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong>Posible cobro duplicado:</strong> Este alumno ya pagó el total de su pensión en{' '}
                    <strong>
                      {MONTH_NAMES[parsedDate.monthIndex]} {parsedDate.year}
                    </strong>{' '}
                    ({formatSoles(targetStatus.paid)}). Verifica antes de ingresar un nuevo abono.
                  </div>
                </div>
              )}

              {/* Payment Entry Fields */}
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      N° de Boleta / Comprobante
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={receiptNumber}
                      onChange={(e) => setReceiptNumber(e.target.value)}
                      placeholder="Ej. Bol. 001-045"
                      className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="text-xs font-semibold text-slate-700">
                        Monto a cobrar (S/) *
                      </label>
                      {targetStatus.debt > 0 ? (
                        <button
                          type="button"
                          onClick={handleAutocompleteDebt}
                          className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 underline underline-offset-2 cursor-pointer tabular-nums"
                        >
                          {amountIsAuto
                            ? 'Autocompletado'
                            : `Completar (${formatSoles(targetStatus.debt)})`}
                        </button>
                      ) : selectedEntry.usualPension > 0 ? (
                        <button
                          type="button"
                          onClick={handleAutocompleteDebt}
                          className="text-[11px] font-medium text-amber-700 hover:text-amber-900 underline underline-offset-2 cursor-pointer tabular-nums"
                        >
                          Usar pensión ({formatSoles(selectedEntry.usualPension)})
                        </button>
                      ) : null}
                    </div>

                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-slate-500">
                        S/
                      </span>
                      <input
                        ref={amountInputRef}
                        type="number"
                        step="any"
                        min="0.01"
                        required
                        autoFocus={Boolean(initialStudentId || initialStudentOverride)}
                        value={amountStr}
                        onChange={(e) => {
                          setAmountStr(e.target.value);
                          setAmountIsAuto(false);
                        }}
                        placeholder="0.00"
                        className="w-full pl-9 pr-3 py-2 text-sm font-mono font-bold text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700 tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                <PaymentMethodSelector
                  value={paymentMethod}
                  onChange={setPaymentMethod}
                  accent="emerald"
                />

                <EvidenceAttachmentInput
                  value={evidence}
                  onChange={setEvidence}
                />

                {targetStatus.existingDayAmount > 0 && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5 font-mono tabular-nums">
                    Ya tiene {formatSoles(targetStatus.existingDayAmount)} en el Día {safeDay}
                    {validAmount > 0 && (
                      <>
                        {' '}
                        → Nuevo total del día:{' '}
                        <strong className="text-amber-950">
                          {formatSoles(roundCurrency(targetStatus.existingDayAmount + validAmount))}
                        </strong>
                      </>
                    )}
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!selectedEntry || validAmount <= 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              Guardar Pago
            </button>
          </div>
        </form>
      </div>

      {selectedEntry && (
        <StudentPhotoViewerModal
          isOpen={photoViewerOpen}
          photoDataUrl={displayedPhotoUrl}
          studentName={selectedEntry.fullName}
          onClose={() => setPhotoViewerOpen(false)}
        />
      )}
    </div>
  );
};

