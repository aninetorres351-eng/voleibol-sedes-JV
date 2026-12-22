import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Loader2,
  Trash2,
  Upload,
  User,
  X,
  ZoomIn,
} from 'lucide-react';
import { getStudentPhotoDoc } from '../data/firestoreService';
import {
  compressStudentPhotoFile,
  getCachedStudentPhoto,
  subscribeStudentPhotoCache,
} from '../utils/studentPhoto';

/**
 * Loads a student's compressed photo once from Firestore (with instant in-memory cache).
 */
export function useStudentPhoto(
  ownerId: string | undefined,
  photoKey: string | undefined
): {
  photoDataUrl: string | null;
  loading: boolean;
} {
  const cleanKey = (photoKey ?? '').trim();
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(() => {
    const cached = getCachedStudentPhoto(cleanKey);
    return cached ?? null;
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (!ownerId || !cleanKey) return false;
    return getCachedStudentPhoto(cleanKey) === undefined;
  });

  useEffect(() => {
    if (!ownerId || !cleanKey) {
      setPhotoDataUrl(null);
      setLoading(false);
      return;
    }

    const unsub = subscribeStudentPhotoCache(cleanKey, (val) => {
      setPhotoDataUrl(val ?? null);
      setLoading(false);
    });

    const cached = getCachedStudentPhoto(cleanKey);
    if (cached !== undefined) {
      setPhotoDataUrl(cached);
      setLoading(false);
      return unsub;
    }

    let cancelled = false;
    setLoading(true);
    getStudentPhotoDoc(ownerId, cleanKey)
      .then((url) => {
        if (!cancelled) {
          setPhotoDataUrl(url);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPhotoDataUrl(null);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      unsub();
    };
  }, [ownerId, cleanKey]);

  return { photoDataUrl, loading };
}

interface StudentPhotoViewerModalProps {
  isOpen: boolean;
  photoDataUrl: string | null;
  studentName: string;
  onClose: () => void;
}

export const StudentPhotoViewerModal: React.FC<StudentPhotoViewerModalProps> = ({
  isOpen,
  photoDataUrl,
  studentName,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen || !photoDataUrl) return null;

  return (
    <div
      className="fixed inset-0 z-[90] bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Foto de ${studentName}`}
    >
      <div
        className="relative bg-white rounded-2xl shadow-2xl overflow-hidden max-w-3xl w-full flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 bg-[#0B1F44] text-white flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h4 className="text-sm font-bold truncate">{studentName}</h4>
            <p className="text-[11px] text-blue-200">Foto del alumno</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar vista previa"
            className="p-1.5 text-blue-200 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-slate-900 flex items-center justify-center p-3">
          <img
            src={photoDataUrl}
            alt={`Foto completa de ${studentName}`}
            className="max-h-[85vh] max-w-full w-auto h-auto object-contain rounded-lg"
          />
        </div>
      </div>
    </div>
  );
};

interface StudentPhotoFieldProps {
  studentName?: string;
  value: string | null;
  onChange: (next: { dataUrl: string; sizeBytes: number } | null) => void;
  disabled?: boolean;
  compact?: boolean;
  onPreview?: (dataUrl: string) => void;
}

export const StudentPhotoField: React.FC<StudentPhotoFieldProps> = ({
  studentName = 'Alumno',
  value,
  onChange,
  disabled = false,
  compact = false,
  onPreview,
}) => {
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [internalViewerOpen, setInternalViewerOpen] = useState(false);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setProcessing(true);
    setErrorMsg(null);
    try {
      const compressed = await compressStudentPhotoFile(file);
      onChange(compressed);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo procesar la foto seleccionada.'
      );
    } finally {
      setProcessing(false);
    }
  };

  const openViewer = () => {
    if (!value) return;
    if (onPreview) {
      onPreview(value);
    } else {
      setInternalViewerOpen(true);
    }
  };

  return (
    <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
      {!compact && (
        <label className="block text-xs font-semibold text-slate-700">
          Foto del alumno (opcional)
        </label>
      )}

      <div
        className={`flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 ${
          compact ? 'p-2.5' : 'p-3'
        }`}
      >
        {/* Thumbnail */}
        {value ? (
          <button
            type="button"
            onClick={openViewer}
            title="Ver foto completa"
            className={`group relative rounded-xl overflow-hidden border border-slate-300 bg-white shrink-0 cursor-pointer ${
              compact ? 'w-14 h-14' : 'w-16 h-16'
            }`}
          >
            <img
              src={value}
              alt={`Foto de ${studentName}`}
              className="w-full h-full object-cover"
            />
            <span className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/35 transition-colors flex items-center justify-center">
              <ZoomIn className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
            </span>
          </button>
        ) : (
          <div
            className={`rounded-xl bg-[#0B1F44]/10 text-[#0B1F44] border border-dashed border-[#0B1F44]/30 flex items-center justify-center shrink-0 ${
              compact ? 'w-14 h-14' : 'w-16 h-16'
            }`}
          >
            {processing ? (
              <Loader2 className="w-5 h-5 animate-spin text-[#0B1F44]" />
            ) : (
              <User className="w-6 h-6 opacity-70" />
            )}
          </div>
        )}

        {/* Actions */}
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={disabled || processing}
              onClick={() => uploadInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#0B1F44] bg-white hover:bg-blue-50 border border-slate-300 rounded-lg disabled:opacity-50 cursor-pointer transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{value ? 'Cambiar' : 'Subir foto'}</span>
            </button>

            <button
              type="button"
              disabled={disabled || processing}
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg disabled:opacity-50 cursor-pointer transition-colors"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Tomar foto</span>
            </button>

            {value && (
              <button
                type="button"
                disabled={disabled || processing}
                onClick={() => {
                  setErrorMsg(null);
                  onChange(null);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg disabled:opacity-50 cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Eliminar</span>
              </button>
            )}
          </div>

          <p className="text-[10px] text-slate-500">
            {processing
              ? 'Comprimiendo foto para guardarla en la nube...'
              : value
              ? 'Haz clic en la miniatura para verla completa.'
              : 'Se comprime automáticamente antes de guardarse en la nube.'}
          </p>
        </div>

        {/* Hidden Inputs */}
        <input
          ref={uploadInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={handleFileSelected}
          className="hidden"
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="user"
          onChange={handleFileSelected}
          className="hidden"
        />
      </div>

      {errorMsg && (
        <p className="text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
          {errorMsg}
        </p>
      )}

      {!onPreview && internalViewerOpen && (
        <StudentPhotoViewerModal
          isOpen={internalViewerOpen}
          photoDataUrl={value}
          studentName={studentName}
          onClose={() => setInternalViewerOpen(false)}
        />
      )}
    </div>
  );
};
