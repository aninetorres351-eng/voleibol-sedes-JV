import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  Layers,
  Lock,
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
import {
  BRANCH_IDS,
  BRANCH_LABELS,
  BRANCH_SHORT_LABELS,
  DEFAULT_BRANCH,
  getBranchBadgeClasses,
  sanitizeBranchId,
} from '../utils/branches';
import {
  ADMIN_EMAIL,
  mapFirebaseAuthError,
  validateStaffUsernameInput,
} from '../utils/authHelpers';

export interface ActiveOperatorInfo {
  id: string;
  fullName: string;
  usernameOrEmail: string;
  role: UserRole;
  assignedBranch?: BranchId;
  isPrimaryOwner: boolean;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMINISTRADOR: 'Administrador (Todas las Sedes)',
  EDITOR: 'Editor (Cajero / Secretaría)',
  SOLO_VISTA: 'Solo Vista',
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  ADMINISTRADOR:
    'Acceso total a las 3 sedes y al Consolidado Global: puede crear/gestionar usuarios, editar o eliminar registros y exportar todo.',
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
  isExactPrimaryAdminSession: boolean;
  primaryOwnerEmail: string;
  primaryOwnerName: string;
  staffUsers: StaffUserRecord[];
  activeOperator: ActiveOperatorInfo;
  onClose: () => void;
  onCreateUser: (payload: {
    fullName: string;
    usernameOrEmail: string;
    loginAlias: string;
    password: string;
    role: UserRole;
    assignedBranch?: BranchId;
  }) => Promise<void>;
  onUpdateUser: (
    staffId: string,
    authUid: string | undefined,
    patch: {
      role?: UserRole;
      assignedBranch?: BranchId;
      active?: boolean;
    }
  ) => Promise<void>;
  onDeleteUser: (
    staffId: string,
    authUid: string | undefined,
    usernameOrEmail: string
  ) => Promise<void>;
  onOpenSwitchOperator: () => void;
}

export const UsersManagementModal: React.FC<UsersManagementModalProps> = ({
  isOpen,
  isExactPrimaryAdminSession,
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
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<UserRole>('EDITOR');
  const [assignedBranch, setAssignedBranch] = useState<BranchId>(DEFAULT_BRANCH);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

  const visibleStaffUsers = staffUsers.filter(
    (u) =>
      isExactPrimaryAdminSession ||
      u.usernameOrEmail.trim().toLowerCase() !== ADMIN_EMAIL.toLowerCase()
  );

  const isCreatingAdmin = role === 'ADMINISTRADOR';
  const previewParsed = usernameInput.trim()
    ? validateStaffUsernameInput(usernameInput)
    : null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanName = fullName.trim();
    if (!cleanName) {
      setFormError('Completa el nombre completo del usuario.');
      return;
    }

    const parsedUser = validateStaffUsernameInput(usernameInput);
    if (parsedUser.error) {
      setFormError(parsedUser.error);
      return;
    }

    if (parsedUser.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
      setFormError(
        'Ese correo pertenece al Administrador Principal y ya tiene acceso total protegido.'
      );
      return;
    }

    if (passwordInput.length < 6) {
      setFormError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    const duplicate = staffUsers.some(
      (u) =>
        u.usernameOrEmail.trim().toLowerCase() === parsedUser.email.toLowerCase() ||
        (u.loginAlias &&
          u.loginAlias.trim().toLowerCase() === parsedUser.alias.toLowerCase())
    );
    if (duplicate) {
      setFormError('Ya existe un usuario registrado con ese usuario o correo.');
      return;
    }

    setIsSaving(true);
    try {
      await onCreateUser({
        fullName: cleanName,
        usernameOrEmail: parsedUser.email,
        loginAlias: parsedUser.alias,
        password: passwordInput,
        role,
        assignedBranch: isCreatingAdmin ? undefined : assignedBranch,
      });
      setFullName('');
      setUsernameInput('');
      setPasswordInput('');
      setShowPassword(false);
      setRole('EDITOR');
      setAssignedBranch(DEFAULT_BRANCH);
    } catch (err) {
      setFormError(mapFirebaseAuthError(err));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="users-management-title"
        className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-5xl overflow-hidden flex flex-col max-h-[90vh]"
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
                Usuarios, Permisos y Sede Asignada
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                Crea administradores globales (todas las sedes) o encargados bloqueados en su sede asignada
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
          {/* Current Session Info */}
          <div className="bg-blue-50/70 border border-blue-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <ShieldCheck className="w-4 h-4 text-blue-800 shrink-0" />
              <div className="text-xs min-w-0">
                {isExactPrimaryAdminSession ? (
                  <div className="font-bold text-slate-900 truncate">
                    Administrador Principal (Google): {primaryOwnerName || primaryOwnerEmail}
                  </div>
                ) : (
                  <div className="font-bold text-slate-900 truncate">
                    Gestión de Usuarios y Permisos
                  </div>
                )}
                <div className="text-slate-600 truncate">
                  Sesión actual:{' '}
                  <strong className="text-slate-900">{activeOperator.fullName}</strong> (
                  {ROLE_LABELS[activeOperator.role]} ·{' '}
                  {activeOperator.role === 'ADMINISTRADOR'
                    ? 'Todas las Sedes'
                    : BRANCH_LABELS[sanitizeBranchId(activeOperator.assignedBranch)]}
                  )
                </div>
              </div>
            </div>

            {visibleStaffUsers.some((u) => u.active) && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSwitchOperator();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-900 bg-white border border-blue-300 hover:bg-blue-50 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <UserCheck className="w-3.5 h-3.5" />
                Previsualizar Sede de Encargado
              </button>
            )}
          </div>

          {/* Create User Form */}
          <form
            onSubmit={handleCreate}
            className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3"
          >
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
              Crear Encargado de Sede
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
                  Usuario o Correo *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="Ej. maria o correo@gmail.com"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
                {previewParsed && !previewParsed.error && !usernameInput.includes('@') && (
                  <p className="text-[10px] text-blue-800 mt-1 truncate">
                    Acceso: <span className="font-mono">{previewParsed.email}</span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Contraseña (mín. 6) *
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    maxLength={64}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full pl-2.5 pr-8 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar' : 'Mostrar'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Rol *
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 cursor-pointer"
                >
                  <option value="ADMINISTRADOR">Administrador (Todas las Sedes)</option>
                  <option value="EDITOR">Editor (Cajero / Secretaría)</option>
                  <option value="SOLO_VISTA">Solo Vista</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Sede Asignada {isCreatingAdmin ? '(Automática)' : '*'}
                </label>
                <select
                  required={!isCreatingAdmin}
                  disabled={isCreatingAdmin}
                  value={isCreatingAdmin ? 'ALL' : assignedBranch}
                  onChange={(e) => setAssignedBranch(e.target.value as BranchId)}
                  className={`w-full px-2.5 py-1.5 text-xs font-semibold border rounded-lg focus:outline-none ${
                    isCreatingAdmin
                      ? 'bg-blue-50 text-blue-900 border-blue-200 cursor-not-allowed'
                      : 'bg-white text-slate-900 border-slate-300 focus:border-slate-900 cursor-pointer'
                  }`}
                >
                  {isCreatingAdmin ? (
                    <option value="ALL">Todas las Sedes</option>
                  ) : (
                    BRANCH_IDS.map((bId) => (
                      <option key={bId} value={bId}>
                        {BRANCH_LABELS[bId]}
                      </option>
                    ))
                  )}
                </select>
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
                {isSaving
                  ? 'Creando cuenta...'
                  : isCreatingAdmin
                  ? 'Crear Administrador'
                  : 'Crear Encargado'}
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
              Usuarios Registrados ({visibleStaffUsers.length + (isExactPrimaryAdminSession ? 1 : 0)})
            </h4>

            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white">
                    <th className="py-2.5 px-3 text-left font-bold">Nombre</th>
                    <th className="py-2.5 px-3 text-left font-bold">Usuario / Correo de acceso</th>
                    <th className="py-2.5 px-3 text-left font-bold">Rol</th>
                    <th className="py-2.5 px-3 text-left font-bold">Sede Asignada</th>
                    <th className="py-2.5 px-3 text-center font-bold">Estado</th>
                    <th className="py-2.5 px-3 text-right font-bold">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {/* Fixed Protected Row: Primary Administrator (ONLY visible to ltorresvargas41@gmail.com) */}
                  {isExactPrimaryAdminSession && (
                    <tr className="bg-blue-50/40">
                      <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                        {primaryOwnerName || 'Administrador Principal'}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-mono text-slate-800">{primaryOwnerEmail}</div>
                        <div className="text-[10px] text-blue-800 font-medium">
                          Cuenta Google Principal
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold rounded-md border bg-blue-100 text-blue-950 border-blue-300">
                          <ShieldCheck className="w-3 h-3" />
                          Administrador Principal
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold rounded-md border bg-blue-50 text-blue-900 border-blue-200">
                          <Layers className="w-3 h-3" />
                          Todas las Sedes
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <span className="px-2 py-0.5 text-[11px] font-semibold rounded-md border bg-emerald-50 text-emerald-800 border-emerald-200">
                          Activo
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <span
                          title="El Administrador Principal está protegido y no puede ser eliminado"
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-500 bg-slate-100 border border-slate-200 rounded"
                        >
                          <Lock className="w-3 h-3" />
                          Protegido
                        </span>
                      </td>
                    </tr>
                  )}

                  {visibleStaffUsers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 px-4 text-center text-slate-500">
                        Aún no has creado administradores adicionales ni encargados de sede. Usa el formulario superior para registrar uno.
                      </td>
                    </tr>
                  ) : (
                    visibleStaffUsers.map((stu, idx) => {
                      const isRowAdmin = stu.role === 'ADMINISTRADOR';
                      const safeBranch = sanitizeBranchId(stu.assignedBranch);
                      const hasDifferentAlias =
                        stu.loginAlias &&
                        stu.loginAlias.toLowerCase() !== stu.usernameOrEmail.toLowerCase();
                      const isSelfRow =
                        !activeOperator.isPrimaryOwner &&
                        (stu.id === activeOperator.id ||
                          (stu.authUid && stu.authUid === activeOperator.id) ||
                          stu.usernameOrEmail.trim().toLowerCase() ===
                            activeOperator.usernameOrEmail.trim().toLowerCase());

                      return (
                        <tr
                          key={stu.id}
                          className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}
                        >
                          <td className="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap">
                            {stu.fullName}
                            {isSelfRow && (
                              <span className="ml-1.5 text-[10px] font-bold text-blue-800 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
                                Tu sesión
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-mono text-slate-800">
                              {hasDifferentAlias ? stu.loginAlias : stu.usernameOrEmail}
                            </div>
                            {hasDifferentAlias && (
                              <div className="text-[10px] font-mono text-slate-400">
                                {stu.usernameOrEmail}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            <select
                              value={stu.role}
                              disabled={Boolean(isSelfRow)}
                              aria-label={`Rol de ${stu.fullName}`}
                              onChange={(e) => {
                                const nextRole = e.target.value as UserRole;
                                void onUpdateUser(stu.id, stu.authUid, {
                                  role: nextRole,
                                  assignedBranch:
                                    nextRole === 'ADMINISTRADOR' ? undefined : safeBranch,
                                });
                              }}
                              className={`px-2 py-1 text-[11px] font-bold rounded-md border focus:outline-none ${
                                isSelfRow ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'
                              } ${getRoleBadgeClasses(stu.role)}`}
                            >
                              <option value="ADMINISTRADOR">
                                Administrador (Todas las Sedes)
                              </option>
                              <option value="EDITOR">Editor (Cajero / Secretaría)</option>
                              <option value="SOLO_VISTA">Solo Vista</option>
                            </select>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {isRowAdmin ? (
                              <select
                                disabled
                                value="ALL"
                                aria-label={`Sede asignada de ${stu.fullName}`}
                                className="px-2 py-1 text-[11px] font-bold rounded-md border bg-blue-50 text-blue-900 border-blue-200 cursor-not-allowed focus:outline-none"
                              >
                                <option value="ALL">Todas las Sedes</option>
                              </select>
                            ) : (
                              <select
                                value={safeBranch}
                                aria-label={`Sede asignada de ${stu.fullName}`}
                                onChange={(e) =>
                                  void onUpdateUser(stu.id, stu.authUid, {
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
                              disabled={Boolean(isSelfRow)}
                              onClick={() =>
                                void onUpdateUser(stu.id, stu.authUid, {
                                  active: !stu.active,
                                })
                              }
                              className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border ${
                                isSelfRow ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'
                              } ${
                                stu.active
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-slate-100 text-slate-500 border-slate-300'
                              }`}
                            >
                              {stu.active ? 'Activo' : 'Suspendido'}
                            </button>
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            {isSelfRow ? (
                              <span className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-400">
                                <Lock className="w-3 h-3" />
                                En uso
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  void onDeleteUser(stu.id, stu.authUid, stu.usernameOrEmail)
                                }
                                title={`Eliminar usuario ${stu.fullName}`}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Eliminar
                              </button>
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
                <Shield className="w-3 h-3" /> Administrador (Todas las Sedes)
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
  isPreviewing?: boolean;
  onClose: () => void;
  onSelectStaffOperator: (staff: StaffUserRecord) => void;
  onRestorePrimaryAdmin: () => void;
}

export const SwitchOperatorModal: React.FC<SwitchOperatorModalProps> = ({
  isOpen,
  staffUsers,
  activeOperator,
  primaryOwnerEmail,
  isPreviewing = false,
  onClose,
  onSelectStaffOperator,
  onRestorePrimaryAdmin,
}) => {
  if (!isOpen) return null;

  const activeStaffList = staffUsers.filter((u) => u.active);
  const isPreviewingOther =
    isPreviewing ||
    activeOperator.role !== 'ADMINISTRADOR';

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
              Previsualizar Vista de Encargado
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Vista actual: <strong>{activeOperator.fullName}</strong> ({ROLE_LABELS[activeOperator.role]}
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
          <p className="text-xs text-slate-600">
            Como Administrador, puedes previsualizar al instante cómo ve el sistema cada usuario o encargado en su sede asignada.
          </p>

          {activeStaffList.length === 0 ? (
            <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3 text-center">
              No hay usuarios activos creados todavía.
            </div>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {activeStaffList.map((stu) => {
                const isRowAdmin = stu.role === 'ADMINISTRADOR';
                const safeBranch = sanitizeBranchId(stu.assignedBranch);
                const isSelected = !activeOperator.isPrimaryOwner && activeOperator.id === stu.id;
                return (
                  <button
                    key={stu.id}
                    type="button"
                    onClick={() => {
                      onSelectStaffOperator(stu);
                      onClose();
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{stu.fullName}</div>
                      <div
                        className={`text-[11px] truncate ${
                          isSelected ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {stu.loginAlias || stu.usernameOrEmail} ·{' '}
                        {stu.role === 'ADMINISTRADOR'
                          ? 'Administrador'
                          : stu.role === 'EDITOR'
                          ? 'Editor'
                          : 'Solo Vista'}
                      </div>
                    </div>
                    {isRowAdmin ? (
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold rounded border shrink-0 ${
                          isSelected
                            ? 'bg-white/15 text-white border-white/25'
                            : 'bg-blue-50 text-blue-900 border-blue-200'
                        }`}
                      >
                        <Layers className="w-2.5 h-2.5 inline mr-1" />
                        Todas las Sedes
                      </span>
                    ) : (
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold rounded border shrink-0 ${
                          isSelected
                            ? 'bg-white/15 text-white border-white/25'
                            : getBranchBadgeClasses(safeBranch)
                        }`}
                      >
                        <MapPin className="w-2.5 h-2.5 inline mr-1" />
                        {BRANCH_SHORT_LABELS[safeBranch]}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {isPreviewingOther && (
            <button
              type="button"
              onClick={() => {
                onRestorePrimaryAdmin();
                onClose();
              }}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              Volver a mi vista de Administrador ({primaryOwnerEmail})
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
