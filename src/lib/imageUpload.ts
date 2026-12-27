export interface PreparedUploadPhoto {
  dataUrl: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  fileName: string;
  byteSize: number;
  width: number;
  height: number;
}

const ACCEPTED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_RAW_INPUT_BYTES = 15 * 1024 * 1024;
const MAX_TARGET_BINARY_BYTES = 2_400_000;
const MAX_DIMENSION = 1920;

function estimateBase64Bytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  return Math.floor((b64.length * 3) / 4);
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected photo file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Selected file is not a readable image.'));
    img.src = src;
  });
}

/** Validates and compresses an image so high-res phone photos fit reliably within upload limits. */
export async function preparePhotoForUpload(file: File): Promise<PreparedUploadPhoto> {
  const normalizedType = file.type.toLowerCase();
  if (!ACCEPTED_MIME_TYPES.has(normalizedType)) {
    throw new Error('Only JPG, PNG, or WebP photo files are supported.');
  }
  if (file.size <= 0 || file.size > MAX_RAW_INPUT_BYTES) {
    throw new Error('Please choose a photo smaller than 15 MB.');
  }

  const rawDataUrl = await readAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);
  const origW = img.naturalWidth || img.width;
  const origH = img.naturalHeight || img.height;

  // Keep already-compact images untouched unless dimensions exceed MAX_DIMENSION
  if (
    file.size <= MAX_TARGET_BINARY_BYTES &&
    origW <= MAX_DIMENSION &&
    origH <= MAX_DIMENSION
  ) {
    return {
      dataUrl: rawDataUrl,
      mimeType: normalizedType as PreparedUploadPhoto['mimeType'],
      fileName: file.name,
      byteSize: file.size,
      width: origW,
      height: origH,
    };
  }

  const scale = Math.min(1, MAX_DIMENSION / Math.max(origW, origH));
  const targetW = Math.max(1, Math.round(origW * scale));
  const targetH = Math.max(1, Math.round(origH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Your browser could not process this photo.');
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const outputMime: 'image/jpeg' | 'image/webp' =
    normalizedType === 'image/webp' ? 'image/webp' : 'image/jpeg';

  let bestUrl = '';
  for (const quality of [0.88, 0.78, 0.68, 0.56]) {
    const candidate = canvas.toDataURL(outputMime, quality);
    bestUrl = candidate;
    if (estimateBase64Bytes(candidate) <= MAX_TARGET_BINARY_BYTES) {
      return {
        dataUrl: candidate,
        mimeType: outputMime,
        fileName: file.name,
        byteSize: estimateBase64Bytes(candidate),
        width: targetW,
        height: targetH,
      };
    }
  }

  if (estimateBase64Bytes(bestUrl) > 3_000_000) {
    throw new Error('Photo is still too large after compression. Please choose a smaller image.');
  }

  return {
    dataUrl: bestUrl,
    mimeType: outputMime,
    fileName: file.name,
    byteSize: estimateBase64Bytes(bestUrl),
    width: targetW,
    height: targetH,
  };
}
