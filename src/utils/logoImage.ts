const MAX_LOGO_DIMENSION = 512;
const MAX_BASE64_LENGTH = 650000;

function loadImageFromSource(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo cargar la imagen seleccionada.'));
    img.src = src;
  });
}

export async function compressLogoFileToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
    throw new Error('Selecciona una imagen válida en formato PNG, JPG o WEBP.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageFromSource(objectUrl);
    const scale = Math.min(
      1,
      MAX_LOGO_DIMENSION / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)
    );
    const width = Math.max(1, Math.round((img.naturalWidth || 256) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 256) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Tu navegador no permite procesar imágenes.');
    }
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const pngCandidate = canvas.toDataURL('image/png');
    if (pngCandidate.length <= MAX_BASE64_LENGTH) {
      return pngCandidate;
    }

    const webpCandidate = canvas.toDataURL('image/webp', 0.88);
    if (webpCandidate.startsWith('data:image/webp;base64,') && webpCandidate.length <= MAX_BASE64_LENGTH) {
      return webpCandidate;
    }

    const jpegCanvas = document.createElement('canvas');
    jpegCanvas.width = width;
    jpegCanvas.height = height;
    const jCtx = jpegCanvas.getContext('2d');
    if (!jCtx) {
      throw new Error('No se pudo comprimir la insignia.');
    }
    jCtx.fillStyle = '#ffffff';
    jCtx.fillRect(0, 0, width, height);
    jCtx.drawImage(img, 0, 0, width, height);

    const jpegCandidate = jpegCanvas.toDataURL('image/jpeg', 0.85);
    if (jpegCandidate.length <= MAX_BASE64_LENGTH) {
      return jpegCandidate;
    }

    return jpegCanvas.toDataURL('image/jpeg', 0.7);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function renderSquarePngIcon(
  src: string,
  size: number,
  paddingRatio = 0.06,
  fillBackground = '#ffffff'
): Promise<string> {
  const img = await loadImageFromSource(src);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo renderizar el ícono.');
  }

  ctx.fillStyle = fillBackground;
  ctx.fillRect(0, 0, size, size);

  const safeMargin = Math.round(size * paddingRatio);
  const boxSize = Math.max(1, size - safeMargin * 2);
  const imgRatio = (img.naturalWidth || 1) / (img.naturalHeight || 1);
  let drawW = boxSize;
  let drawH = boxSize;
  if (imgRatio > 1) {
    drawH = Math.round(boxSize / imgRatio);
  } else if (imgRatio < 1) {
    drawW = Math.round(boxSize * imgRatio);
  }

  const dx = Math.round((size - drawW) / 2);
  const dy = Math.round((size - drawH) / 2);
  ctx.drawImage(img, dx, dy, drawW, drawH);

  return canvas.toDataURL('image/png');
}
