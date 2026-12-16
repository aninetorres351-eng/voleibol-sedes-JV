import React, { useState } from 'react';
import {
  Check,
  Eye,
  KeyRound,
  MapPin,
  Pencil,
  Plus,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { BranchId, StaffUserRecord, UserRole } from '../types/club';
import { generatePinSalt, hashPinWithSalt, verifyPinHash } from '../utils/pinHash';
import {
  BRANCH_IDS,
  BRANCH_LABELS,
  BRANCH_SHORT_LABELS,
  DEFAULT_BRANCH,
  getBranchBadgeClasses,
  sanitizeBranchId,
} from '../utils/branches';

export interface ActiveOperatorInfo {
  id: string;
  fullName: string;
  usernameOrEmail: string;
  role: UserRole;
  assignedBranch?: BranchId;
  isPrimaryOwner: boolean;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMINISTRADOR: 'Administrador',
  EDITOR: 'Editor (Cajero / Secretaría)',
  SOLO_VISTA: 'Solo Vista',
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  ADMINISTRADOR:
    'Acceso total a las 3 sedes: crear y gestionar usuarios, editar o eliminar registros y ver el consolidado global.',
  EDITOR:
    'Solo accede a su sede asignada: puede agregar alumnos, registrar pagos/egresos y exportar Excel de su sede.',
  SOLO_VISTA:
    'Solo lectura en su sede asignada: puede consultar movimientos, estado de cuenta y exportar Excel sin editar ni cobrar.',
};

export function getRoleBadgeClasses(role: UserRole): string {
  if (role === 'ADMINISTRADOR') {
    return 'bg-blue-50 text-blue-900 border-blue-200';
  }
  if (role === 'EDITOR') {
    return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  }
  return 'bg-amber-50 text-amber-800 border-amber-200';
}

interface UsersManagementModalProps {
  isOpen: boolean;
  primaryOwnerEmail: string;
  primaryOwnerName: string;
  staffUsers: StaffUserRecord[];
  activeOperator: ActiveOperatorInfo;
  onClose: () => void;
  onCreateUser: (payload: {
    fullName: string;
    usernameOrEmail: string;
    role: UserRole;
    assignedBranch?: BranchId;
    pinSalt: string;
    pinHash: string;
  }) => Promise<void>;
  onUpdateUser: (
    staffId: string,
    patch: {
      role?: UserRole;
      assignedBranch?: BranchId;
      active?: boolean;
      pinSalt?: string;
      pinHash?: string;
    }
  ) => Promise<void>;
  onDeleteUser: (staffId: string) => Promise<void>;
  onOpenSwitchOperator: () => void;
}

export const UsersManagementModal: React.FC<UsersManagementModalProps> = ({
  isOpen,
  primaryOwnerEmail,
  primaryOwnerName,
  staffUsers,
  activeOperator,
  onClose,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
  onOpenSwitchOperator,
}) => {
  const [fullName, setFullName] = useState('');
  const [usernameOrEmail, setUsernameOrEmail] = useState('');
  const [pinOrPassword, setPinOrPassword] = useState('');
  const [role, setRole] = useState<UserRole>('EDITOR');
  const [assignedBranch, setAssignedBranch] = useState<BranchId>(DEFAULT_BRANCH);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [resetPinUserId, setResetPinUserId] = useState<string | null>(null);
  const [newPinDraft, setNewPinDraft] = useState('');

  if (!isOpen) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanName = fullName.trim();
    const cleanUser = usernameOrEmail.trim();
    const cleanPin = pinOrPassword.trim();

    if (!cleanName || !cleanUser) {
      setFormError('Completa el nombre y el usuario o correo.');
      return;
    }
    if (cleanPin.length < 4) {
      setFormError('La contraseña o PIN debe tener al menos 4 caracteres.');
      return;
    }
    const duplicate = staffUsers.some(
      (u) => u.usernameOrEmail.trim().toLowerCase() === cleanUser.toLowerCase()
    );
    if (duplicate) {
      setFormError('Ya existe un usuario con ese correo o identificador.');
      return;
    }

    setIsSaving(true);
    try {
      const salt = generatePinSalt();
      const hash = await hashPinWithSalt(cleanPin, salt);
      await onCreateUser({
        fullName: cleanName,
        usernameOrEmail: cleanUser,
        role,
        assignedBranch: role === 'ADMINISTRADOR' ? undefined : assignedBranch,
        pinSalt: salt,
        pinHash: hash,
      });
      setFullName('');
      setUsernameOrEmail('');
      setPinOrPassword('');
      setRole('EDITOR');
      setAssignedBranch(DEFAULT_BRANCH);
    } catch {
      setFormError('No se pudo guardar el usuario en la nube.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveResetPin = async (staffId: string) => {
    const cleanPin = newPinDraft.trim();
    if (cleanPin.length < 4) return;
    const salt = generatePinSalt();
    const hash = await hashPinWithSalt(cleanPin, salt);
    await onUpdateUser(staffId, { pinSalt: salt, pinHash: hash });
    setResetPinUserId(null);
    setNewPinDraft('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="users-management-title"
        className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3
                id="users-management-title"
                className="text-sm font-bold text-slate-900 truncate"
              >
                Usuarios, Roles y Sede Asignada
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                Asigna permisos y restringe la visibilidad estrictamente por sede para Editor o Solo Vista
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

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Primary Account & Current Session Info */}
          <div className="bg-blue-50/70 border border-blue-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <ShieldCheck className="w-4 h-4 text-blue-800 shrink-0" />
              <div className="text-xs min-w-0">
                <div className="font-bold text-slate-900 truncate">
                  Administrador Principal (Google): {primaryOwnerName || primaryOwnerEmail}
                </div>
                <div className="text-slate-600 truncate">
                  Operador actual:{' '}
                  <strong className="text-slate-900">{activeOperator.fullName}</strong> (
                  {ROLE_LABELS[activeOperator.role]} ·{' '}
                  {activeOperator.role === 'ADMINISTRADOR'
                    ? 'Todas las Sedes'
                    : BRANCH_LABELS[sanitizeBranchId(activeOperator.assignedBranch)]}
                  )
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSwitchOperator();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-900 bg-white border border-blue-300 hover:bg-blue-50 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <UserCheck className="w-3.5 h-3.5" />
              Probar / Cambiar Operador
            </button>
          </div>

          {/* Create User Form */}
          <form
            onSubmit={handleCreate}
            className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3"
          >
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
              Nuevo Usuario
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Nombre completo *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ej. María Paredes"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Correo o Usuario *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={usernameOrEmail}
                  onChange={(e) => setUsernameOrEmail(e.target.value)}
                  placeholder="Ej. caja1 o correo@club.pe"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Contraseña / PIN *
                </label>
                <input
                  type="password"
                  required
                  minLength={4}
                  maxLength={32}
                  value={pinOrPassword}
                  onChange={(e) => setPinOrPassword(e.target.value)}
                  placeholder="Mínimo 4 caracteres"
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Rol asignado *
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 cursor-pointer"
                >
                  <option value="EDITOR">Editor (Cajero / Secretaría)</option>
                  <option value="SOLO_VISTA">Solo Vista</option>
                  <option value="ADMINISTRADOR">Administrador</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Sede Asignada *
                </label>
                {role === 'ADMINISTRADOR' ? (
                  <div className="px-2.5 py-1.5 text-xs font-semibold text-blue-900 bg-blue-50 border border-blue-200 rounded-lg truncate">
                    Todas las Sedes (3)
                  </div>
                ) : (
                  <select
                    required
                    value={assignedBranch}
                    onChange={(e) => setAssignedBranch(e.target.value as BranchId)}
                    className="w-full px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 cursor-pointer"
                  >
                    {BRANCH_IDS.map((bId) => (
                      <option key={bId} value={bId}>
                        {BRANCH_LABELS[bId]}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-[11px] text-slate-600">{ROLE_DESCRIPTIONS[role]}</p>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                {isSaving ? 'Guardando...' : 'Crear Usuario'}
              </button>
            </div>

            {formError && (
              <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                {formError}
              </div>
            )}
          </form>

          {/* Users List */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
              Usuarios Registrados ({staffUsers.length})
            </h4>

            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white">
                    <th className="py-2.5 px-3 text-left font-bold">Nombre</th>
                    <th className="py-2.5 px-3 text-left font-bold">Usuario / Correo</th>
                    <th className="py-2.5 px-3 text-left font-bold">Rol</th>
                    <th className="py-2.5 px-3 text-left font-bold">Sede Asignada</th>
                    <th className="py-2.5 px-3 text-center font-bold">Estado</th>
                    <th className="py-2.5 px-3 text-right font-bold">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {staffUsers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 px-4 text-center text-slate-500">
                        Aún no has creado usuarios adicionales. Agrega un Cajero/Editor o un usuario de Solo Vista asignado a una sede.
                      </td>
                    </tr>
                  ) : (
                    staffUsers.map((stu, idx) => {
                      const isResetting = resetPinUserId === stu.id;
                      const safeBranch = sanitizeBranchId(stu.assignedBranch);
                      return (
                        <tr
                          key={stu.id}
                          className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}
                        >
                          <td className="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap">
                            {stu.fullName}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-700">
                            {stu.usernameOrEmail}
                          </td>
                          <td className="py-2.5 px-3">
                            <select
                              value={stu.role}
                              aria-label={`Rol de ${stu.fullName}`}
                              onChange={(e) => {
                                const nextRole = e.target.value as UserRole;
                                void onUpdateUser(stu.id, {
                                  role: nextRole,
                                  assignedBranch:
                                    nextRole === 'ADMINISTRADOR' ? undefined : safeBranch,
                                });
                              }}
                              className={`px-2 py-1 text-[11px] font-bold rounded-md border cursor-pointer focus:outline-none ${getRoleBadgeClasses(
                                stu.role
                              )}`}
                            >
                              <option value="ADMINISTRADOR">Administrador</option>
                              <option value="EDITOR">Editor (Cajero / Secretaría)</option>
                              <option value="SOLO_VISTA">Solo Vista</option>
                            </select>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {stu.role === 'ADMINISTRADOR' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-blue-50 text-blue-900 border border-blue-200 rounded-md">
                                <MapPin className="w-3 h-3" />
                                Todas las Sedes
                              </span>
                            ) : (
                              <select
                                value={safeBranch}
                                aria-label={`Sede asignada de ${stu.fullName}`}
                                onChange={(e) =>
                                  void onUpdateUser(stu.id, {
                                    assignedBranch: e.target.value as BranchId,
                                  })
                                }
                                className={`px-2 py-1 text-[11px] font-bold rounded-md border cursor-pointer focus:outline-none ${getBranchBadgeClasses(
                                  safeBranch
                                )}`}
                              >
                                {BRANCH_IDS.map((bId) => (
                                  <option key={bId} value={bId}>
                                    {BRANCH_LABELS[bId]}
                                  </option>
                                ))}
                              </select>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                void onUpdateUser(stu.id, { active: !stu.active })
                              }
                              className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border cursor-pointer ${
                                stu.active
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-slate-100 text-slate-500 border-slate-300'
                              }`}
                            >
                              {stu.active ? 'Activo' : 'Suspendido'}
                            </button>
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            {isResetting ? (
                              <div className="inline-flex items-center gap-1">
                                <input
                                  type="password"
                                  minLength={4}
                                  value={newPinDraft}
                                  onChange={(e) => setNewPinDraft(e.target.value)}
                                  placeholder="Nuevo PIN"
                                  className="w-24 px-2 py-1 text-xs font-mono border border-blue-900 rounded focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => void handleSaveResetPin(stu.id)}
                                  title="Guardar nuevo PIN"
                                  className="p-1 text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResetPinUserId(null);
                                    setNewPinDraft('');
                                  }}
                                  title="Cancelar"
                                  className="p-1 text-slate-500 hover:bg-slate-100 rounded cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResetPinUserId(stu.id);
                                    setNewPinDraft('');
                                  }}
                                  title="Cambiar PIN / Contraseña"
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-blue-900 hover:bg-blue-50 rounded cursor-pointer"
                                >
                                  <KeyRound className="w-3 h-3" />
                                  PIN
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void onDeleteUser(stu.id)}
                                  title={`Eliminar usuario ${stu.fullName}`}
                                  className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Role Legend */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
            <div className="p-2.5 rounded-lg bg-blue-50/50 border border-blue-200">
              <div className="font-bold text-blue-900 flex items-center gap-1">
                <Shield className="w-3 h-3" /> Administrador
              </div>
              <p className="text-slate-600 mt-0.5">{ROLE_DESCRIPTIONS.ADMINISTRADOR}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-emerald-50/50 border border-emerald-200">
              <div className="font-bold text-emerald-800 flex items-center gap-1">
                <Pencil className="w-3 h-3" /> Editor (Cajero)
              </div>
              <p className="text-slate-600 mt-0.5">{ROLE_DESCRIPTIONS.EDITOR}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-amber-50/50 border border-amber-200">
              <div className="font-bold text-amber-800 flex items-center gap-1">
                <Eye className="w-3 h-3" /> Solo Vista
              </div>
              <p className="text-slate-600 mt-0.5">{ROLE_DESCRIPTIONS.SOLO_VISTA}</p>
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};

interface SwitchOperatorModalProps {
  isOpen: boolean;
  staffUsers: StaffUserRecord[];
  activeOperator: ActiveOperatorInfo;
  primaryOwnerEmail: string;
  onClose: () => void;
  onSelectStaffOperator: (staff: StaffUserRecord) => void;
  onRestorePrimaryAdmin: () => Promise<void>;
}

export const SwitchOperatorModal: React.FC<SwitchOperatorModalProps> = ({
  isOpen,
  staffUsers,
  activeOperator,
  primaryOwnerEmail,
  onClose,
  onSelectStaffOperator,
  onRestorePrimaryAdmin,
}) => {
  const [usernameInput, setUsernameInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  if (!isOpen) return null;

  const activeStaffList = staffUsers.filter((u) => u.active);

  const handleStaffLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const normalizedUser = usernameInput.trim().toLowerCase();
    const cleanPin = pinInput.trim();
    if (!normalizedUser || !cleanPin) {
      setErrorMsg('Ingresa el usuario/correo y su contraseña o PIN.');
      return;
    }

    const matched = activeStaffList.find(
      (u) => u.usernameOrEmail.trim().toLowerCase() === normalizedUser
    );
    if (!matched) {
      setErrorMsg('Usuario no encontrado o suspendido.');
      return;
    }

    setIsVerifying(true);
    try {
      const ok = await verifyPinHash(cleanPin, matched.pinSalt, matched.pinHash);
      if (!ok) {
        setErrorMsg('Contraseña o PIN incorrecto.');
        return;
      }
      onSelectStaffOperator(matched);
      onClose();
    } finally {
      setIsVerifying(false);
    }
  };

  const handleRestoreAdmin = async () => {
    setErrorMsg(null);
    setIsVerifying(true);
    try {
      await onRestorePrimaryAdmin();
      onClose();
    } catch {
      setErrorMsg(
        'Se requiere confirmar con tu cuenta de Google para volver al modo Administrador Principal.'
      );
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="switch-operator-title"
        className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <h3 id="switch-operator-title" className="text-sm font-bold text-slate-900">
              Cambiar Operador / Acceso por Sede
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Activo: <strong>{activeOperator.fullName}</strong> ({ROLE_LABELS[activeOperator.role]}
              {activeOperator.role !== 'ADMINISTRADOR' && activeOperator.assignedBranch
                ? ` · ${BRANCH_LABELS[activeOperator.assignedBranch]}`
                : ' · Todas las Sedes'}
              )
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {activeStaffList.length > 0 && (
            <div>
              <div className="text-[11px] font-semibold text-slate-600 mb-1.5">
                Seleccionar usuario registrado (ingresa su PIN abajo):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeStaffList.map((stu) => {
                  const branchTag =
                    stu.role === 'ADMINISTRADOR'
                      ? 'Todas'
                      : BRANCH_SHORT_LABELS[sanitizeBranchId(stu.assignedBranch)];
                  return (
                    <button
                      key={stu.id}
                      type="button"
                      onClick={() => {
                        setUsernameInput(stu.usernameOrEmail);
                        setErrorMsg(null);
                      }}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer ${
                        usernameInput.trim().toLowerCase() ===
                        stu.usernameOrEmail.trim().toLowerCase()
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {stu.fullName} ·{' '}
                      {stu.role === 'EDITOR'
                        ? 'Editor'
                        : stu.role === 'SOLO_VISTA'
                        ? 'Vista'
                        : 'Admin'}{' '}
                      ({branchTag})
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <form onSubmit={handleStaffLogin} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Correo o Usuario
              </label>
              <input
                type="text"
                required
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                placeholder="Ej. caja1 o correo@club.pe"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Contraseña / PIN
              </label>
              <input
                type="password"
                required
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="••••"
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>

            {errorMsg && (
              <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={isVerifying}
              className="w-full py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              {isVerifying ? 'Verificando...' : 'Ingresar como Operador'}
            </button>
          </form>

          {!activeOperator.isPrimaryOwner && (
            <div className="pt-3 border-t border-slate-200 space-y-2">
              <p className="text-[11px] text-slate-500">
                Para volver al modo <strong>Administrador Principal</strong> ({primaryOwnerEmail}), valida tu cuenta de Google:
              </p>
              <button
                type="button"
                disabled={isVerifying}
                onClick={() => void handleRestoreAdmin()}
                className="w-full inline-flex items-center justify-center gap-2 py-2 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                Volver a Administrador Principal (Google)
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
