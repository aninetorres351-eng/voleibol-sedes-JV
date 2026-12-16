import type { EvidenceDraft } from '../types/club';

export const ALLOWED_EVIDENCE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
] as const;

// Safe upper limit inside Firestore's 1 MiB document size cap
export const MAX_EVIDENCE_DATA_URL_LENGTH = 900_000;
const SAFE_DATA_URL_REGEX =
  /^data:(image\/(jpeg|jpg|png|webp|gif)|application\/pdf);base64,[A-Za-z0-9+/=]+$/;

export function isValidEvidenceDataUrl(dataUrl: string): boolean {
  return (
    typeof dataUrl === 'string' &&
    dataUrl.length > 20 &&
    dataUrl.length <= 920_000 &&
    SAFE_DATA_URL_REGEX.test(dataUrl)
  );
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('No se pudo leer el archivo seleccionado.'));
      }
    };
    reader.onerror = () => reject(new Error('Error al leer el archivo.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo procesar la imagen seleccionada.'));
    img.src = src;
  });
}

async function compressImageDataUrl(rawDataUrl: string): Promise<string> {
  const img = await loadImageElement(rawDataUrl);
  const maxDim = 1400;
  let targetW = img.naturalWidth || img.width;
  let targetH = img.naturalHeight || img.height;

  if (targetW > maxDim || targetH > maxDim) {
    const ratio = Math.min(maxDim / targetW, maxDim / targetH);
    targetW = Math.max(1, Math.round(targetW * ratio));
    targetH = Math.max(1, Math.round(targetH * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawDataUrl;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  for (const quality of [0.82, 0.68, 0.54, 0.42]) {
    const candidate = canvas.toDataURL('image/jpeg', quality);
    if (candidate.length <= MAX_EVIDENCE_DATA_URL_LENGTH) {
      return candidate;
    }
  }
  return canvas.toDataURL('image/jpeg', 0.35);
}

export async function processEvidenceFile(file: File): Promise<EvidenceDraft> {
  const rawMime = file.type.toLowerCase();
  const normalizedMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const isPdf =
    normalizedMime === 'application/pdf' ||
    file.name.toLowerCase().endsWith('.pdf');
  const isImage =
    normalizedMime === 'image/jpeg' ||
    normalizedMime === 'image/png' ||
    normalizedMime === 'image/webp' ||
    normalizedMime === 'image/gif';

  if (!isPdf && !isImage) {
    throw new Error(
      'Formato no compatible. Sube una foto (JPG, PNG, WEBP) o un comprobante en PDF.'
    );
  }

  const cleanName = (file.name || (isPdf ? 'comprobante.pdf' : 'comprobante.jpg'))
    .trim()
    .slice(0, 140);

  if (isPdf) {
    if (file.size > 640 * 1024) {
      throw new Error(
        `El PDF "${cleanName}" pesa ${formatFileSize(file.size)}. El máximo permitido para PDF en la nube es 640 KB.`
      );
    }
    const dataUrl = await readFileAsDataUrl(file);
    if (!isValidEvidenceDataUrl(dataUrl) || dataUrl.length > MAX_EVIDENCE_DATA_URL_LENGTH) {
      throw new Error(
        'El archivo PDF excede el tamaño máximo permitido o no es válido.'
      );
    }
    return {
      fileName: cleanName,
      mimeType: 'application/pdf',
      sizeBytes: Math.max(1, file.size),
      dataUrl,
    };
  }

  // Image handling with smart compression for phone screenshots
  const rawDataUrl = await readFileAsDataUrl(file);
  let finalDataUrl = rawDataUrl;
  let finalMime = normalizedMime;

  if (
    !isValidEvidenceDataUrl(rawDataUrl) ||
    rawDataUrl.length > 260_000 ||
    normalizedMime === 'image/png'
  ) {
    finalDataUrl = await compressImageDataUrl(rawDataUrl);
    finalMime = 'image/jpeg';
  }

  if (!isValidEvidenceDataUrl(finalDataUrl) || finalDataUrl.length > MAX_EVIDENCE_DATA_URL_LENGTH) {
    throw new Error(
      'La imagen sigue siendo demasiado pesada tras comprimirla. Intenta con una captura más liviana.'
    );
  }

  const approxBytes = Math.max(1, Math.round((finalDataUrl.length * 3) / 4));
  return {
    fileName: cleanName,
    mimeType: finalMime,
    sizeBytes: approxBytes,
    dataUrl: finalDataUrl,
  };
}

export function dataUrlToBlobUrl(dataUrl: string): string | null {
  if (!isValidEvidenceDataUrl(dataUrl)) return null;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx <= 0) return null;
  const header = dataUrl.slice(0, commaIdx);
  const base64 = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/^data:([^;]+);base64$/);
  const mimeType = mimeMatch?.[1] ?? 'application/octet-stream';

  try {
    const binary = window.atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mimeType });
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}
