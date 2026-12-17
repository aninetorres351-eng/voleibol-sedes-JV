import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'light' | 'dark-header';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'light',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const buttonClass =
    variant === 'dark-header'
      ? 'inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/25 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer'
      : 'inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0B1F44] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  const iconClass =
    variant === 'dark-header' ? 'w-3.5 h-3.5 text-blue-200' : 'w-3.5 h-3.5 text-[#0B1F44]';

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        title="Instalar Voleibol JV como aplicación en tu equipo o celular"
        className={buttonClass}
      >
        <Download className={iconClass} />
        Instalar App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Agregar Voleibol JV a la pantalla de inicio en iPhone/iPad"
          className={buttonClass}
        >
          <Smartphone className={iconClass} />
          Instalar App
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 bg-[#0B1F44]/60 backdrop-blur-[1px] flex items-center justify-center p-4">
            <div
              role="dialog"
              aria-modal="true"
              className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-sm w-full p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#0B1F44]">
                  Instalar Voleibol JV en iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Cerrar"
                  className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-xs text-slate-700 space-y-2 list-decimal pl-4">
                <li>
                  Toca el botón{' '}
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                    <Share className="w-3.5 h-3.5 text-[#0B1F44]" /> Compartir
                  </span>{' '}
                  en la barra inferior de Safari.
                </li>
                <li>
                  Desliza hacia abajo y selecciona{' '}
                  <strong>&ldquo;Agregar a inicio&rdquo;</strong> para guardar el acceso directo con la insignia oficial.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2 text-xs font-bold text-white bg-[#E03A24] hover:bg-[#c8301c] rounded-lg cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
