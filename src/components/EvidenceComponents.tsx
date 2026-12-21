import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  FileImage,
  FileText,
  Loader2,
  Paperclip,
  Trash2,
  X,
} from 'lucide-react';
import type { EvidenceDraft, EvidenceRecord, MovementRecord } from '../types/club';
import { getEvidenceDoc } from '../data/firestoreService';
import {
  dataUrlToBlobUrl,
  formatFileSize,
  processEvidenceFile,
} from '../utils/evidence';
import { getBranchLabel, getBranchLogo } from '../utils/branches';
import { formatSoles } from '../utils/calendar';

interface EvidenceAttachmentInputProps {
  value: EvidenceDraft | null;
  onChange: (next: EvidenceDraft | null) => void;
  compact?: boolean;
}

export const EvidenceAttachmentInput: React.FC<EvidenceAttachmentInputProps> = ({
  value,
  onChange,
  compact = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    setIsProcessing(true);
    try {
      const processed = await processEvidenceFile(file);
      onChange(processed);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo adjuntar el archivo seleccionado.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const isPdf = value?.mimeType === 'application/pdf';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-semibold text-slate-700">
          Adjuntar Evidencia / Comprobante (Foto o PDF)
        </label>
        <span className="text-[10px] text-slate-400">Opcional</span>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*,application/pdf"
        onChange={(e) => void handleFileChange(e)}
        className="hidden"
      />

      {!value ? (
        <button
          type="button"
          disabled={isProcessing}
          onClick={() => inputRef.current?.click()}
          className={`w-full border border-dashed border-slate-300 hover:border-blue-800 hover:bg-blue-50/40 bg-white rounded-lg px-3 ${
            compact ? 'py-2' : 'py-2.5'
          } flex items-center justify-center gap-2 text-xs text-slate-600 transition-colors cursor-pointer disabled:opacity-60`}
        >
          {isProcessing ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-800" />
              <span>Procesando comprobante...</span>
            </>
          ) : (
            <>
              <Paperclip className="w-3.5 h-3.5 text-blue-800 shrink-0" />
              <span className="truncate">
                Subir captura de Yape, transferencia o boleta en PDF
              </span>
            </>
          )}
        </button>
      ) : (
        <div className="bg-white border border-slate-300 rounded-lg p-2 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {isPdf ? (
              <div className="w-10 h-10 rounded-md bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
            ) : (
              <img
                src={value.dataUrl}
                alt={value.fileName}
                className="w-10 h-10 rounded-md object-cover border border-slate-200 shrink-0 bg-slate-100"
              />
            )}
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 truncate">
                {value.fileName}
              </div>
              <div className="text-[11px] text-slate-500 font-mono">
                {isPdf ? 'PDF' : 'Imagen'} · {formatFileSize(value.sizeBytes)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="px-2 py-1 text-[11px] font-medium text-blue-900 hover:bg-blue-50 rounded cursor-pointer"
            >
              Cambiar
            </button>
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                onChange(null);
              }}
              title="Quitar evidencia adjunta"
              className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-2.5 py-1.5">
          {errorMsg}
        </div>
      )}
    </div>
  );
};

interface EvidencePreviewModalProps {
  isOpen: boolean;
  uid: string;
  movement: MovementRecord | null;
  onClose: () => void;
}

export const EvidencePreviewModal: React.FC<EvidencePreviewModalProps> = ({
  isOpen,
  uid,
  movement,
  onClose,
}) => {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [evidence, setEvidence] = useState<EvidenceRecord | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !movement?.evidenceId || !uid) {
      setEvidence(null);
      setErrorMsg(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    setEvidence(null);

    getEvidenceDoc(uid, movement.evidenceId)
      .then((docData) => {
        if (cancelled) return;
        if (!docData) {
          setErrorMsg('No se encontró el archivo adjunto en la nube.');
        } else {
          setEvidence(docData);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMsg('No se pudo cargar la evidencia desde Firebase.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, movement?.evidenceId, uid]);

  useEffect(() => {
    if (!evidence?.dataUrl) {
      setBlobUrl(null);
      return;
    }
    const url = dataUrlToBlobUrl(evidence.dataUrl);
    setBlobUrl(url);
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [evidence?.dataUrl]);

  if (!isOpen || !movement) return null;

  const isPdf =
    (evidence?.mimeType || movement.evidenceMimeType) === 'application/pdf';
  const displayName =
    evidence?.fileName || movement.evidenceName || 'comprobante_pago';

  return (
    <div className="fixed inset-0 z-[60] bg-[#0B1F44]/65 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="evidence-viewer-title"
        className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#0B1F44] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {getBranchLogo(movement.branch) ? (
              <div className="w-10 h-10 rounded-lg bg-white p-0.5 flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
                <img
                  src={getBranchLogo(movement.branch)!}
                  alt={`Escudo ${getBranchLabel(movement.branch)}`}
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              <div className="w-9 h-9 rounded-lg bg-[#E03A24] text-white flex items-center justify-center shrink-0">
                {isPdf ? (
                  <FileText className="w-4 h-4" />
                ) : (
                  <FileImage className="w-4 h-4" />
                )}
              </div>
            )}
            <div className="min-w-0">
              <h3
                id="evidence-viewer-title"
                className="text-sm font-bold text-white truncate"
              >
                Evidencia de Pago · {movement.subject}
              </h3>
              <p className="text-xs text-blue-200 mt-0.5 truncate font-mono">
                {getBranchLabel(movement.branch)} · {movement.dateLabel} {movement.timeLabel} ·{' '}
                <strong className="text-emerald-300">{formatSoles(movement.amount)}</strong>
                {movement.receiptNumber ? ` · Bol. ${movement.receiptNumber}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 text-blue-200 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Viewer Body */}
        <div className="flex-1 overflow-auto bg-slate-100 p-4 flex items-center justify-center min-h-[320px]">
          {loading ? (
            <div className="flex flex-col items-center gap-2 text-xs text-slate-600">
              <Loader2 className="w-6 h-6 animate-spin text-[#0B1F44]" />
              <span>Descargando comprobante desde Firebase...</span>
            </div>
          ) : errorMsg ? (
            <div className="bg-white border border-rose-200 text-rose-700 rounded-lg px-4 py-3 text-xs font-medium">
              {errorMsg}
            </div>
          ) : evidence && blobUrl ? (
            isPdf ? (
              <iframe
                src={blobUrl}
                title={displayName}
                className="w-full h-[65vh] rounded-lg border border-slate-300 bg-white"
              />
            ) : (
              <img
                src={blobUrl}
                alt={displayName}
                className="max-w-full max-h-[68vh] object-contain rounded-lg border border-slate-300 bg-white shadow-sm"
              />
            )
          ) : null}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-slate-500 truncate max-w-sm">
            Archivo: <strong className="text-slate-800">{displayName}</strong>
            {evidence?.sizeBytes ? ` (${formatFileSize(evidence.sizeBytes)})` : ''}
          </div>

          <div className="flex items-center gap-2">
            {blobUrl && (
              <a
                href={blobUrl}
                download={displayName}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#E03A24] hover:bg-[#c8301c] rounded-lg transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Descargar Comprobante
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
