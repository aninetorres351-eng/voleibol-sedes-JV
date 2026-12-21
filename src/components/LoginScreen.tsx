import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase/config';
import { DEFAULT_LOGO_PATH } from '../data/storage';
import { resolveStaffMembershipForUser } from '../data/firestoreService';
import {
  ADMIN_EMAIL,
  isPrimaryAdminUser,
  mapFirebaseAuthError,
  validateStaffUsernameInput,
} from '../utils/authHelpers';

interface LoginScreenProps {
  logoDataUrl?: string | null;
  externalError?: string | null;
  onClearExternalError?: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  logoDataUrl,
  externalError,
  onClearExternalError,
}) => {
  const [googleLoading, setGoogleLoading] = useState(false);
  const [staffLoading, setStaffLoading] = useState(false);
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [logoError, setLogoError] = useState(false);

  const activeError = errorMsg ?? externalError ?? null;
  const isBusy = googleLoading || staffLoading;

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    setErrorMsg(null);
    onClearExternalError?.();
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (!isPrimaryAdminUser(cred.user)) {
        const membership = await resolveStaffMembershipForUser(cred.user);
        const isAuthorizedGoogleAdmin = Boolean(
          membership &&
            membership.active &&
            membership.ownerId &&
            membership.role === 'ADMINISTRADOR'
        );
        if (!isAuthorizedGoogleAdmin) {
          await signOut(auth);
          setErrorMsg(
            `Esta cuenta de Google no está autorizada como Administrador. Usa la cuenta principal (${ADMIN_EMAIL}), solicita al Administrador que te registre con rol "Administrador (Todas las Sedes)", o ingresa abajo con tu usuario y contraseña.`
          );
        }
      }
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleStaffSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    onClearExternalError?.();

    const parsed = validateStaffUsernameInput(usernameInput);
    if (parsed.error) {
      setErrorMsg(parsed.error);
      return;
    }
    if (!passwordInput) {
      setErrorMsg('Ingresa tu contraseña.');
      return;
    }

    setStaffLoading(true);
    try {
      await signInWithEmailAndPassword(auth, parsed.email, passwordInput);
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setStaffLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0B1F44] via-[#102b5c] to-[#081633] flex items-center justify-center p-4">
      <div className="bg-white border border-white/20 rounded-2xl shadow-2xl max-w-md w-full p-7 space-y-5">
        {/* Club Branding */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="w-24 h-24 rounded-2xl border-2 border-[#0B1F44]/15 bg-white flex items-center justify-center overflow-hidden shadow-md">
            {!logoError ? (
              <img
                src={DEFAULT_LOGO_PATH || logoDataUrl || undefined}
                alt="Insignia Club de Voleibol de Alto Rendimiento"
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="w-full h-full object-contain p-1.5"
              />
            ) : (
              <div className="w-full h-full bg-[#0B1F44] text-white flex flex-col items-center justify-center text-xs font-bold">
                <span>VOLEY</span>
                <span className="text-[#E03A24]">CLUB</span>
              </div>
            )}
          </div>

          <div>
            <h1 className="text-lg font-extrabold text-[#0B1F44] tracking-tight text-balance">
              CLUB DE VOLEIBOL DE ALTO RENDIMIENTO
            </h1>
            <p className="text-xs font-bold text-[#E03A24] mt-1">
              Control de Ingresos, Pensiones y Egresos
            </p>
          </div>
        </div>

        {activeError && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium"
          >
            {activeError}
          </div>
        )}

        {/* Administrator Google Sign-In */}
        <div className="space-y-2.5">
          <div className="bg-blue-50/70 border border-blue-200 rounded-xl px-3.5 py-2.5 text-[11px] text-slate-700 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0B1F44] shrink-0 mt-0.5" />
            <span>
              <strong>Administradores:</strong> acceso con Google para el Administrador Principal o correos autorizados como Administrador (Todas las Sedes).
            </span>
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isBusy}
            className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-3 text-sm font-bold text-white bg-[#0B1F44] hover:bg-[#132f63] disabled:opacity-60 rounded-xl shadow-sm transition-colors cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            {googleLoading ? 'Conectando...' : 'Iniciar sesión con Google'}
          </button>
        </div>

        {/* Divider */}
        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-slate-200" />
          <span className="px-3 text-[11px] font-medium text-slate-500 bg-white whitespace-nowrap">
            o ingresa con usuario y contraseña
          </span>
          <div className="flex-grow border-t border-slate-200" />
        </div>

        {/* Staff / Admin Credentials Form */}
        <form onSubmit={handleStaffSignIn} className="space-y-3.5">
          <div>
            <label
              htmlFor="staff-login-username"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Usuario / Correo
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="staff-login-username"
                type="text"
                required
                autoComplete="username"
                disabled={isBusy}
                value={usernameInput}
                onChange={(e) => {
                  setUsernameInput(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                  onClearExternalError?.();
                }}
                placeholder="Ej. maria o correo@gmail.com"
                className="w-full pl-9 pr-3 py-2.5 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 disabled:bg-slate-50"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="staff-login-password"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Contraseña
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="staff-login-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                disabled={isBusy}
                value={passwordInput}
                onChange={(e) => {
                  setPasswordInput(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                  onClearExternalError?.();
                }}
                placeholder="••••••••"
                className="w-full pl-9 pr-9 py-2.5 text-xs font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-slate-900 disabled:bg-slate-50"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-3.5 h-3.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isBusy}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-[#E03A24] hover:bg-[#c8301c] disabled:opacity-60 rounded-xl shadow-sm transition-colors cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            {staffLoading ? 'Verificando acceso...' : 'Ingresar'}
          </button>
        </form>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 pt-1">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
          <span>Acceso aislado por sede y sincronizado en Firebase</span>
        </div>
      </div>
    </div>
  );
};
