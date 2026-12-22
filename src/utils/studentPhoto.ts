export const MAX_STUDENT_PHOTO_DATA_URL_LENGTH = 210_000;
const SAFE_PHOTO_DATA_URL_REGEX =
  /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

export function isValidStudentPhotoDataUrl(dataUrl: string): boolean {
  return (
    typeof dataUrl === 'string' &&
    dataUrl.length > 20 &&
    dataUrl.length <= 220_000 &&
    SAFE_PHOTO_DATA_URL_REGEX.test(dataUrl)
  );
}

export function computeStudentPhotoKey(dni: string | undefined, docId: string): string {
  const cleanDni = (dni ?? '').replace(/\D/g, '');
  if (cleanDni.length === 8) {
    return `dni_${cleanDni}`;
  }
  const safeDocId = docId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  return `stu_${safeDocId || 'unknown'}`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('No se pudo leer la imagen seleccionada.'));
      }
    };
    reader.onerror = () => reject(new Error('Error al leer la imagen.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo procesar la foto seleccionada.'));
    img.src = src;
  });
}

/**
 * Compresses any uploaded or camera photo into a sharp portrait-friendly JPEG
 * sized safely below Firestore's limits (<= 210 KB Base64 string).
 */
export async function compressStudentPhotoFile(file: File): Promise<{
  dataUrl: string;
  sizeBytes: number;
}> {
  const mime = file.type.toLowerCase();
  const isImage =
    mime === 'image/jpeg' ||
    mime === 'image/jpg' ||
    mime === 'image/png' ||
    mime === 'image/webp' ||
    mime === 'image/gif' ||
    /\.(jpe?g|png|webp|gif)$/i.test(file.name);

  if (!isImage) {
    throw new Error('Formato no válido. Selecciona una imagen JPG, PNG o WEBP.');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);

  const dimensionSteps = [720, 600, 480, 360];
  const qualitySteps = [0.82, 0.72, 0.62, 0.5];

  for (const maxDim of dimensionSteps) {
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
    if (!ctx) continue;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    for (const quality of qualitySteps) {
      const candidate = canvas.toDataURL('image/jpeg', quality);
      if (
        candidate.length <= MAX_STUDENT_PHOTO_DATA_URL_LENGTH &&
        isValidStudentPhotoDataUrl(candidate)
      ) {
        const approxBytes = Math.max(1, Math.round((candidate.length * 3) / 4));
        return { dataUrl: candidate, sizeBytes: approxBytes };
      }
    }
  }

  throw new Error('La foto sigue siendo demasiado pesada tras comprimirla. Intenta con otra imagen.');
}

// Lightweight in-memory session cache so student photos load once and update instantaneously
const photoCache = new Map<string, string | null>();
const cacheListeners = new Map<string, Set<(val: string | null | undefined) => void>>();

function notifyPhotoListeners(photoKey: string, val: string | null) {
  const listeners = cacheListeners.get(photoKey);
  if (!listeners) return;
  for (const cb of listeners) {
    cb(val);
  }
}

export function getCachedStudentPhoto(photoKey: string | undefined): string | null | undefined {
  if (!photoKey) return null;
  return photoCache.get(photoKey);
}

export function setCachedStudentPhoto(photoKey: string, dataUrl: string | null): void {
  if (!photoKey) return;
  photoCache.set(photoKey, dataUrl);
  notifyPhotoListeners(photoKey, dataUrl);
}

export function clearStudentPhotoCache(): void {
  photoCache.clear();
}

export function subscribeStudentPhotoCache(
  photoKey: string,
  cb: (val: string | null | undefined) => void
): () => void {
  let set = cacheListeners.get(photoKey);
  if (!set) {
    set = new Set();
    cacheListeners.set(photoKey, set);
  }
  set.add(cb);
  return () => {
    set?.delete(cb);
    if (set && set.size === 0) {
      cacheListeners.delete(photoKey);
    }
  };
}
