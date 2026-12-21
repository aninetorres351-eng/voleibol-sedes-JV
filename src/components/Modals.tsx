import React, { useMemo, useRef, useState } from 'react';
import {
  Banknote,
  Building2,
  Calendar,
  Check,
  Copy,
  IdCard,
  MapPin,
  Phone,
  Plus,
  Search,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import type {
  BranchFilter,
  BranchId,
  EvidenceDraft,
  MonthIndex,
  PaymentMethod,
  StudentPaymentRow,
  YearLedgerData,
} from '../types/club';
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
import { getStudentDebt, getStudentTotalPaid } from '../utils/calculations';
import { EvidenceAttachmentInput } from './EvidenceComponents';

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
  onClose: () => void;
  onAdd: (payload: {
    targetBranch: BranchId;
    boleta: string;
    fullName: string;
    dni: string;
    phone: string;
    pension: number;
    initialYear?: number;
    initialMonthIndex?: MonthIndex;
    initialDay?: number;
    initialAmount?: number;
    initialReceiptNumber?: string;
    initialPaymentMethod?: PaymentMethod;
    initialEvidence?: EvidenceDraft;
  }) => void;
}

export const AddStudentModal: React.FC<AddStudentModalProps> = ({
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
  const [fullName, setFullName] = useState('');
  const [dni, setDni] = useState('');
  const [phone, setPhone] = useState('');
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
      pension: safePension,
      initialYear: hasInit ? parsedInitialDate.year : undefined,
      initialMonthIndex: hasInit ? parsedInitialDate.monthIndex : undefined,
      initialDay: hasInit ? safeInitialDay : undefined,
      initialAmount: hasInit ? roundCurrency(parsedInitAmt) : undefined,
      initialReceiptNumber: hasInit ? initialReceiptNumber.trim() : undefined,
      initialPaymentMethod: hasInit ? initialPaymentMethod : undefined,
      initialEvidence: hasInit && initialEvidence ? initialEvidence : undefined,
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
              Guardar Alumno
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
  activeYear: number;
  activeMonthIndex: MonthIndex;
  selectedBranch: BranchFilter;
  yearsData: Record<number, YearLedgerData>;
  initialStudentId?: string;
  initialDateStr?: string;
  onClose: () => void;
  onSavePayment: (payload: {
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
}

export const RegisterPaymentModal: React.FC<RegisterPaymentModalProps> = ({
  isOpen,
  activeYear,
  activeMonthIndex,
  selectedBranch,
  yearsData,
  initialStudentId,
  initialDateStr,
  onClose,
  onSavePayment,
}) => {
  const [dateStr, setDateStr] = useState<string>(
    () => initialDateStr || getTodayDateString()
  );
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    () => initialStudentId || ''
  );
  const [amountStr, setAmountStr] = useState('');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Efectivo');
  const [evidence, setEvidence] = useState<EvidenceDraft | null>(null);
  const paymentDateInputRef = useRef<HTMLInputElement>(null);

  // Parse selected date into year, monthIndex, day
  const parsedDate = useMemo(() => parseDateInput(dateStr), [dateStr]);

  const targetDaysInMonth = useMemo(
    () => getDaysInMonth(parsedDate.year, parsedDate.monthIndex),
    [parsedDate.year, parsedDate.monthIndex]
  );

  const safeDay = Math.min(parsedDate.day, targetDaysInMonth);

  const targetMonthStudents = useMemo(
    () => yearsData[parsedDate.year]?.[parsedDate.monthIndex]?.students ?? [],
    [yearsData, parsedDate.year, parsedDate.monthIndex]
  );

  const activeMonthStudents = useMemo(
    () => yearsData[activeYear]?.[activeMonthIndex]?.students ?? [],
    [yearsData, activeYear, activeMonthIndex]
  );

  // Use students of the chosen date's month if populated; otherwise fall back to active month's roster
  const usingFallbackRoster =
    targetMonthStudents.length === 0 && activeMonthStudents.length > 0;
  const sourceStudents = usingFallbackRoster
    ? activeMonthStudents
    : targetMonthStudents;

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return sourceStudents;
    return sourceStudents.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.boleta.toLowerCase().includes(q) ||
        getBranchLabel(s.branch).toLowerCase().includes(q)
    );
  }, [sourceStudents, studentSearch]);

  // Determine effective selected student
  const selectedStudent = useMemo(() => {
    const explicit = sourceStudents.find((s) => s.id === selectedStudentId);
    if (explicit) return explicit;
    // Default to first student with debt in target month, else first in list
    const withDebt = sourceStudents.find(
      (s) => getStudentDebt(s, targetDaysInMonth) > 0
    );
    return withDebt ?? sourceStudents[0] ?? null;
  }, [sourceStudents, selectedStudentId, targetDaysInMonth]);

  if (!isOpen) return null;

  const resolvedBranch: BranchId = selectedStudent
    ? sanitizeBranchId(selectedStudent.branch)
    : selectedBranch === 'ALL'
    ? DEFAULT_BRANCH
    : selectedBranch;

  const selectedDebt = selectedStudent
    ? usingFallbackRoster
      ? roundCurrency(selectedStudent.pension)
      : getStudentDebt(selectedStudent, targetDaysInMonth)
    : 0;

  const selectedPaid = selectedStudent
    ? usingFallbackRoster
      ? 0
      : getStudentTotalPaid(selectedStudent, targetDaysInMonth)
    : 0;

  const existingDayAmount =
    selectedStudent && !usingFallbackRoster
      ? selectedStudent.dailyPayments[safeDay] || 0
      : 0;

  const parsedInputAmount = parseFloat(amountStr.replace(',', '.'));
  const validAmount =
    Number.isFinite(parsedInputAmount) && parsedInputAmount > 0
      ? roundCurrency(parsedInputAmount)
      : 0;

  const handleAutocompleteDebt = () => {
    if (selectedDebt > 0) {
      setAmountStr(selectedDebt.toFixed(2));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent || validAmount <= 0) return;

    onSavePayment({
      targetBranch: resolvedBranch,
      targetYear: parsedDate.year,
      targetMonthIndex: parsedDate.monthIndex,
      day: safeDay,
      studentId: usingFallbackRoster ? undefined : selectedStudent.id,
      studentName: selectedStudent.fullName,
      pension: selectedStudent.pension,
      amount: validAmount,
      receiptNumber: receiptNumber.trim(),
      paymentMethod,
      evidence: evidence ?? undefined,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0B1F44]/60 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="register-payment-title"
        className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] overflow-hidden flex flex-col"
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
                {getBranchLabel(resolvedBranch)} · Día {safeDay} de{' '}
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
                  onClick={() => setDateStr(getTodayDateString())}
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
                  onChange={(e) => setDateStr(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 text-xs font-mono font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700 cursor-pointer"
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

          {/* Student Search & Selection */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Seleccionar Alumno ({sourceStudents.length} disponibles)
            </label>
            <div className="relative mb-2">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Buscar alumno por nombre..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>

            {sourceStudents.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500 border border-slate-200 rounded-lg bg-slate-50">
                No hay alumnos registrados en este mes. Agrega un alumno primero.
              </div>
            ) : (
              <div className="border border-slate-200 rounded-lg max-h-36 overflow-y-auto divide-y divide-slate-100">
                {filteredStudents.length === 0 ? (
                  <div className="p-3 text-center text-xs text-slate-500">
                    No se encontraron alumnos con "{studentSearch}".
                  </div>
                ) : (
                  filteredStudents.map((stu) => {
                    const isSelected = selectedStudent?.id === stu.id;
                    const debt = usingFallbackRoster
                      ? stu.pension
                      : getStudentDebt(stu, targetDaysInMonth);
                    return (
                      <button
                        key={stu.id}
                        type="button"
                        onClick={() => setSelectedStudentId(stu.id)}
                        className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-50 text-emerald-950 font-semibold'
                            : 'hover:bg-slate-50 text-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                              isSelected
                                ? 'bg-emerald-700 border-emerald-700 text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {isSelected && <Check className="w-2.5 h-2.5" />}
                          </span>
                          <span className="truncate">{stu.fullName}</span>
                          {selectedBranch === 'ALL' && stu.branch && (
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border shrink-0 ${getBranchBadgeClasses(
                                stu.branch
                              )}`}
                            >
                              {getBranchShortLabel(stu.branch)}
                            </span>
                          )}
                        </div>
                        <div className="text-right font-mono tabular-nums shrink-0">
                          {debt > 0 ? (
                            <span className="text-rose-700 font-semibold">
                              Debe {formatSoles(debt)}
                            </span>
                          ) : (
                            <span className="text-emerald-700 font-medium">
                              Al día
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}

            {usingFallbackRoster && (
              <p className="text-[11px] text-amber-700 mt-1.5">
                {MONTH_NAMES[parsedDate.monthIndex]} {parsedDate.year} aún no tiene alumnos; se inscribirá automáticamente al alumno seleccionado al guardar.
              </p>
            )}
          </div>

          {/* Selected Student Summary + Receipt + Amount + Evidence */}
          {selectedStudent && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs border-b border-slate-200 pb-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-semibold text-slate-900 truncate">
                    {selectedStudent.fullName}
                  </span>
                  {selectedBranch === 'ALL' && (
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border shrink-0 ${getBranchBadgeClasses(
                        resolvedBranch
                      )}`}
                    >
                      {getBranchShortLabel(resolvedBranch)}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 font-mono tabular-nums text-[11px]">
                  <span className="text-slate-600">
                    Pensión: {formatSoles(selectedStudent.pension)}
                  </span>
                  <span className="text-slate-600">
                    Pagado: {formatSoles(selectedPaid)}
                  </span>
                  <span
                    className={
                      selectedDebt > 0
                        ? 'text-rose-700 font-bold'
                        : 'text-emerald-700 font-bold'
                    }
                  >
                    Adeuda: {formatSoles(selectedDebt)}
                  </span>
                </div>
              </div>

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
                    {selectedDebt > 0 ? (
                      <button
                        type="button"
                        onClick={handleAutocompleteDebt}
                        className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 underline underline-offset-2 cursor-pointer tabular-nums"
                      >
                        Completar ({formatSoles(selectedDebt)})
                      </button>
                    ) : (
                      <span className="text-[11px] text-emerald-700 font-medium">
                        Al día
                      </span>
                    )}
                  </div>

                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-slate-500">
                      S/
                    </span>
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      required
                      autoFocus={Boolean(initialStudentId)}
                      value={amountStr}
                      onChange={(e) => setAmountStr(e.target.value)}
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

              {existingDayAmount > 0 && validAmount > 0 && (
                <p className="text-[11px] text-slate-600 font-mono tabular-nums">
                  Ya tiene {formatSoles(existingDayAmount)} en el Día {safeDay} → Nuevo total del día:{' '}
                  <span className="font-bold text-slate-900">
                    {formatSoles(roundCurrency(existingDayAmount + validAmount))}
                  </span>
                </p>
              )}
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
              disabled={!selectedStudent || validAmount <= 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              Guardar Pago
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

