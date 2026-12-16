import React, { useState } from 'react';
import { CloudCheck, LogIn, ShieldCheck } from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../firebase/config';
import { DEFAULT_LOGO_PATH } from '../data/storage';

export const LoginScreen: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [logoError, setLogoError] = useState(false);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (message.includes('popup-closed-by-user')) {
        setErrorMsg('Se cerró la ventana de inicio de sesión. Intenta nuevamente.');
      } else {
        setErrorMsg('No se pudo iniciar sesión con Google. Verifica tu conexión e intenta de nuevo.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm max-w-md w-full p-7 space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="w-20 h-20 rounded-2xl border border-slate-200 bg-white flex items-center justify-center overflow-hidden shadow-xs">
            {!logoError ? (
              <img
                src={DEFAULT_LOGO_PATH}
                alt="Logo Club de Voleibol de Alto Rendimiento"
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="w-full h-full object-contain p-1.5"
              />
            ) : (
              <div className="w-full h-full bg-slate-900 text-white flex flex-col items-center justify-center text-xs font-bold">
                <span>VOLEY</span>
                <span className="text-rose-400">CLUB</span>
              </div>
            )}
          </div>

          <div>
            <h1 className="text-lg font-extrabold text-slate-900 tracking-tight text-balance">
              CLUB DE VOLEIBOL DE ALTO RENDIMIENTO
            </h1>
            <p className="text-xs font-semibold text-blue-900 mt-1">
              Control de Ingresos, Pensiones y Egresos
            </p>
          </div>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-xs text-slate-600">
          <div className="flex items-center gap-2 text-slate-800 font-semibold">
            <CloudCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>Sincronización automática en Firebase Firestore</span>
          </div>
          <p className="leading-relaxed">
            Inicia sesión con tu cuenta de Google para guardar tus registros de{' '}
            <strong>ACADEMIA</strong> y <strong>VACACIONES</strong> en la nube en tiempo real y acceder desde cualquier dispositivo.
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
            {errorMsg}
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={loading}
          className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-3 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
        >
          <LogIn className="w-4 h-4" />
          {loading ? 'Conectando...' : 'Iniciar sesión con Google'}
        </button>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
          <span>Tus datos financieros están protegidos bajo tu cuenta</span>
        </div>
      </div>
    </div>
  );
};
