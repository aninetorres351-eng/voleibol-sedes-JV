import React, { useRef, useState } from 'react';
import {
  Building2,
  Camera,
  Clock,
  CloudCheck,
  CloudUpload,
  Download,
  FileCheck2,
  FileSpreadsheet,
  GraduationCap,
  Layers,
  Lock,
  LogOut,
  MapPin,
  RotateCcw,
  Shield,
  Sun,
  Trash2,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import type { ActiveTab, BranchFilter, Modality, MonthIndex } from '../types/club';
import { MONTH_NAMES } from '../utils/calendar';
import { DEFAULT_LOGO_PATH } from '../data/storage';
import {
  BRANCH_IDS,
  BRANCH_LABELS,
  BRANCH_SHORT_LABELS,
  getBranchFilterLabel,
  sanitizeBranchId,
} from '../utils/branches';
import {
  getRoleBadgeClasses,
  ROLE_LABELS,
  type ActiveOperatorInfo,
} from './UserPermissionsModal';
import { compressLogoFileToDataUrl } from '../utils/logoImage';
import { PWAInstallButton } from './PWAInstallButton';

export type CloudSyncStatus = 'saved' | 'saving' | 'error';

interface ClubHeaderProps {
  selectedYear: number;
  onYearChange: (year: number) => void;
  selectedModality: Modality;
  onModalityChange: (modality: Modality) => void;
  selectedBranch: BranchFilter;
  onBranchChange: (branch: BranchFilter) => void;
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  logoDataUrl: string | null;
  onLogoChange: (dataUrl: string | null) => void;
  onExportExcel: () => void;
  isExporting: boolean;
  onOpenDailyClosing: () => void;
  onExportJsonBackup: () => void;
  onImportJsonBackup: (file: File) => void;
  onClearAllData: () => void;
  cloudStatus: CloudSyncStatus;
  userEmail: string | null;
  activeOperator: ActiveOperatorInfo;
  canSwitchOperator?: boolean;
  onOpenUsersManagement: () => void;
  onOpenSwitchOperator: () => void;
  onSignOut: () => void;
}

const AVAILABLE_YEARS = [2026, 2027, 2028, 2029, 2030];

export const ClubHeader: React.FC<ClubHeaderProps> = ({
  selectedYear,
  onYearChange,
  selectedModality,
  onModalityChange,
  selectedBranch,
  onBranchChange,
  activeTab,
  onTabChange,
  logoDataUrl,
  onLogoChange,
  onExportExcel,
  isExporting,
  onOpenDailyClosing,
  onExportJsonBackup,
  onImportJsonBackup,
  onClearAllData,
  cloudStatus,
  userEmail,
  activeOperator,
  canSwitchOperator = false,
  onOpenUsersManagement,
  onOpenSwitchOperator,
  onSignOut,
}) => {
  const isAdmin = activeOperator.role === 'ADMINISTRADOR';
  const canEditLogo = isAdmin;
  const lockedBranchId = sanitizeBranchId(activeOperator.assignedBranch);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const [logoError, setLogoError] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canEditLogo) return;
    if (!file.type.startsWith('image/')) return;
    try {
      const compressedDataUrl = await compressLogoFileToDataUrl(file);
      setLogoError(false);
      onLogoChange(compressedDataUrl);
    } catch {
      // Ignore invalid/unreadable images
    }
  };

  const handleBackupFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onImportJsonBackup(file);
    setMenuOpen(false);
    e.target.value = '';
  };

  const effectiveLogoSrc = logoDataUrl || DEFAULT_LOGO_PATH;

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm">
      {/* Top Dark Navy Identity & Actions Bar */}
      <div className="bg-[#0B1F44] text-white border-b border-[#163166]">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
          {/* Club Logo + Title */}
          <div className="flex items-center gap-4 min-w-0">
            <div className="relative group shrink-0">
              <button
                type="button"
                disabled={!canEditLogo}
                onClick={() => {
                  if (canEditLogo) logoInputRef.current?.click();
                }}
                title={
                  canEditLogo
                    ? 'Clic para subir o cambiar la insignia global del club'
                    : 'Insignia oficial del Club de Voleibol de Alto Rendimiento'
                }
                className={`w-20 h-20 rounded-2xl border-2 border-white/25 bg-white overflow-hidden flex items-center justify-center shadow-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E03A24] ${
                  !canEditLogo ? 'cursor-default' : 'hover:border-[#E03A24] cursor-pointer'
                }`}
              >
                {!logoError ? (
                  <img
                    src={effectiveLogoSrc}
                    alt="Insignia del Club de Voleibol de Alto Rendimiento"
                    referrerPolicy="no-referrer"
                    onError={() => setLogoError(true)}
                    className="w-full h-full object-contain p-1"
                  />
                ) : (
                  <div className="w-full h-full bg-[#0B1F44] text-white flex flex-col items-center justify-center text-xs font-bold tracking-tight">
                    <span>VOLEY</span>
                    <span className="text-[#E03A24]">CLUB</span>
                  </div>
                )}
                {canEditLogo && (
                  <span className="absolute inset-0 bg-[#0B1F44]/65 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                    <Camera className="w-5 h-5" />
                  </span>
                )}
              </button>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={(e) => void handleLogoFileChange(e)}
                className="hidden"
                aria-label="Subir insignia global del club"
              />
              {logoDataUrl && canEditLogo && (
                <button
                  type="button"
                  onClick={() => {
                    setLogoError(false);
                    onLogoChange(null);
                  }}
                  title="Restaurar insignia predeterminada"
                  className="absolute -bottom-1.5 -right-1.5 w-6 h-6 rounded-full bg-white border border-slate-300 text-slate-700 hover:text-[#E03A24] hover:border-[#E03A24] flex items-center justify-center shadow-xs transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="min-w-0">
              <h1 className="text-base sm:text-lg lg:text-xl font-extrabold tracking-tight text-white truncate">
                CLUB DE VOLEIBOL DE ALTO RENDIMIENTO - CONTROL DE INGRESOS Y EGRESOS
              </h1>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-blue-200 mt-1">
                <span>Control de Pensiones y Caja Mensual</span>
                <span aria-hidden="true">·</span>
                <span>Moneda: Soles (S/)</span>
                <span aria-hidden="true">·</span>
                {cloudStatus === 'saving' ? (
                  <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                    <CloudUpload className="w-3.5 h-3.5 animate-pulse" />
                    Guardando en la nube...
                  </span>
                ) : cloudStatus === 'error' ? (
                  <span className="inline-flex items-center gap-1 text-rose-300 font-semibold">
                    Error de sincronización
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                    <CloudCheck className="w-3.5 h-3.5" />
                    Guardado en la nube ✓
                  </span>
                )}
                {userEmail && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-blue-200/90 truncate max-w-[200px]">
                      {userEmail}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Right Controls: Operator Role, Users & Permissions, Year, Backup, Cierre Diario, Export Excel */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canSwitchOperator ? (
              <button
                type="button"
                onClick={onOpenSwitchOperator}
                title="Previsualizar vista de encargado o volver a Administrador"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${getRoleBadgeClasses(
                  activeOperator.role
                )}`}
              >
                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="max-w-[130px] truncate">{activeOperator.fullName}</span>
                <span className="opacity-70">·</span>
                <span>
                  {activeOperator.role === 'ADMINISTRADOR'
                    ? 'Admin'
                    : activeOperator.role === 'EDITOR'
                    ? 'Editor'
                    : 'Solo Vista'}
                </span>
              </button>
            ) : (
              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap shrink-0 ${getRoleBadgeClasses(
                  activeOperator.role
                )}`}
              >
                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="max-w-[130px] truncate">{activeOperator.fullName}</span>
                <span className="opacity-70">·</span>
                <span>
                  {activeOperator.role === 'EDITOR' ? 'Editor' : 'Solo Vista'}
                </span>
              </div>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={onOpenUsersManagement}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/20 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-blue-200" />
                Usuarios y Permisos
              </button>
            )}

            <PWAInstallButton variant="dark-header" />

            <label className="flex items-center gap-2 bg-white/10 border border-white/20 rounded-lg px-3 py-1.5 text-sm text-white">
              <span className="text-blue-200 font-medium whitespace-nowrap">Año:</span>
              <select
                value={selectedYear}
                onChange={(e) => onYearChange(Number(e.target.value))}
                aria-label="Seleccionar año"
                className="bg-transparent font-display font-bold text-white focus:outline-none cursor-pointer tabular-nums [&>option]:text-slate-900"
              >
                {AVAILABLE_YEARS.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </label>

            {/* Local Backup & Account Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="px-3 py-2 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/20 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isAdmin ? 'Respaldo' : 'Cuenta'}
              </button>

              {menuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-1.5 w-64 bg-white text-slate-900 border border-slate-200 rounded-xl shadow-xl py-1.5 z-50 text-xs">
                    <div className="px-3.5 py-2 border-b border-slate-100 text-[11px] text-slate-500">
                      Sesión: <strong className="text-slate-800">{ROLE_LABELS[activeOperator.role]}</strong>
                      {!isAdmin && (
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          Sede asignada: <strong>{BRANCH_LABELS[lockedBranchId]}</strong>
                        </div>
                      )}
                    </div>
                    {canSwitchOperator && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onOpenSwitchOperator();
                        }}
                        className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Shield className="w-3.5 h-3.5 text-blue-700" />
                        Previsualizar Vista de Encargado
                      </button>
                    )}
                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onExportJsonBackup();
                            setMenuOpen(false);
                          }}
                          className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-slate-500" />
                          Descargar copia de seguridad (.json)
                        </button>
                        <button
                          type="button"
                          onClick={() => backupInputRef.current?.click()}
                          className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5 text-slate-500" />
                          Restaurar copia (.json) a la nube
                        </button>
                        <div className="my-1 border-t border-slate-100" />
                        <button
                          type="button"
                          onClick={() => {
                            onClearAllData();
                            setMenuOpen(false);
                          }}
                          className="w-full px-3.5 py-2 text-left text-rose-700 hover:bg-rose-50 flex items-center gap-2.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                          Vaciar todos los registros
                        </button>
                      </>
                    )}
                    <div className="my-1 border-t border-slate-100" />
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onSignOut();
                      }}
                      className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5 text-slate-500" />
                      Cerrar sesión
                    </button>
                  </div>
                </>
              )}
              <input
                ref={backupInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleBackupFileChange}
                className="hidden"
              />
            </div>

            <button
              type="button"
              onClick={onOpenDailyClosing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#E03A24] hover:bg-[#c8301c] rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileCheck2 className="w-4 h-4" />
              Cierre Diario
            </button>

            <button
              type="button"
              onClick={onExportExcel}
              disabled={isExporting}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              {isExporting
                ? 'Generando...'
                : 'Exportar a Excel (.xlsx)'}
            </button>
          </div>
        </div>
      </div>

      {/* Main Modality + Active Branch (Sede) Bar */}
      <div className="bg-slate-50/90">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
            {/* Modality Switch */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#0B1F44]/70 whitespace-nowrap shrink-0 hidden sm:inline">
                Modalidad:
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onModalityChange('ACADEMIA')}
                  className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold tracking-wide rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedModality === 'ACADEMIA'
                      ? 'bg-[#0B1F44] text-white border-[#0B1F44] shadow-xs'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100 hover:text-[#0B1F44]'
                  }`}
                >
                  <GraduationCap className="w-4 h-4" />
                  ACADEMIA
                </button>

                <button
                  type="button"
                  onClick={() => onModalityChange('VACACIONES')}
                  className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold tracking-wide rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedModality === 'VACACIONES'
                      ? 'bg-[#E03A24] text-white border-[#E03A24] shadow-xs'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100 hover:text-[#E03A24]'
                  }`}
                >
                  <Sun className="w-4 h-4" />
                  VACACIONES
                </button>
              </div>
            </div>

            <div className="h-6 w-px bg-slate-300 hidden md:block" aria-hidden="true" />

            {/* Active Branch (Sede) Selector */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-[#0B1F44]/70 whitespace-nowrap shrink-0 inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#E03A24]" />
                Sede activa:
              </span>

              {isAdmin ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {BRANCH_IDS.map((bId) => {
                    const isActive = selectedBranch === bId;
                    return (
                      <button
                        key={bId}
                        type="button"
                        onClick={() => onBranchChange(bId)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isActive
                            ? 'bg-[#0B1F44] text-white border-[#0B1F44] shadow-xs'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100 hover:text-[#0B1F44]'
                        }`}
                      >
                        <Building2 className="w-3.5 h-3.5 shrink-0" />
                        {BRANCH_SHORT_LABELS[bId]}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => onBranchChange('ALL')}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedBranch === 'ALL'
                        ? 'bg-[#0B1F44] text-white border-[#0B1F44] shadow-xs'
                        : 'bg-blue-50 text-[#0B1F44] border-blue-200 hover:bg-blue-100'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5 shrink-0" />
                    Todas las Sedes (Consolidado Admin)
                  </button>
                </div>
              ) : (
                <div
                  title="Sede bloqueada según tu usuario asignado"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold bg-[#0B1F44] text-white border border-[#0B1F44] rounded-lg whitespace-nowrap shrink-0 select-none"
                >
                  <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>{BRANCH_LABELS[lockedBranchId]}</span>
                  <span className="text-[10px] font-medium text-blue-200">
                    (Sede Asignada)
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="text-xs text-slate-500 hidden xl:block">
            Vista:{' '}
            <span className="font-bold text-[#0B1F44]">
              {isAdmin ? getBranchFilterLabel(selectedBranch) : BRANCH_LABELS[lockedBranchId]}
            </span>{' '}
            · <span className="font-bold text-[#0B1F44]">{selectedModality}</span>
          </div>
        </div>
      </div>

      {/* Month Tabs + INGRESOS Y EGRESOS TOTAL */}
      <nav
        aria-label="Meses del año y resumen anual"
        className="bg-slate-100 border-t border-slate-200"
      >
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 flex items-center gap-1 overflow-x-auto ledger-scroll py-1.5">
          {MONTH_NAMES.map((monthName, idx) => {
            const monthIndex = idx as MonthIndex;
            const isActive = activeTab === monthIndex;
            return (
              <button
                key={monthName}
                type="button"
                onClick={() => onTabChange(monthIndex)}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-[#0B1F44] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#0B1F44] hover:bg-white'
                }`}
              >
                {monthName}
              </button>
            );
          })}

          <div className="h-4 w-px bg-slate-300 mx-1.5 shrink-0" aria-hidden="true" />

          <button
            type="button"
            onClick={() => onTabChange('ANNUAL')}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'ANNUAL'
                ? 'bg-[#0B1F44] text-white shadow-xs'
                : 'text-[#0B1F44] bg-blue-50 hover:bg-blue-100 border border-blue-200'
            }`}
          >
            INGRESOS Y EGRESOS TOTAL
          </button>

          <button
            type="button"
            onClick={() => onTabChange('HISTORY')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'HISTORY'
                ? 'bg-[#0B1F44] text-white shadow-xs'
                : 'text-slate-700 bg-white hover:bg-slate-50 border border-slate-300'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            HISTORIAL DE MOVIMIENTOS
          </button>
        </div>
      </nav>
    </header>
  );
};
