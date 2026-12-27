export interface PreparedPhotoPreview {
  originalFile: File;
  previewDataUrl: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  fileName: string;
  originalByteSize: number;
  width: number;
  height: number;
}

const ACCEPTED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_ORIGINAL_BYTES = 50 * 1024 * 1024;
const PREVIEW_MAX_DIMENSION = 480;

export function readFileAsDataUrl(file: File): Promise<string> {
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

/**
 * Generates a lightweight compressed thumbnail strictly for local UI preview while preserving the
 * untouched full-resolution `originalFile` for upload and download.
 */
export async function preparePhotoPreview(file: File): Promise<PreparedPhotoPreview> {
  const normalizedType = file.type.toLowerCase();
  if (!ACCEPTED_MIME_TYPES.has(normalizedType)) {
    throw new Error('Only JPG, PNG, or WebP photo files are supported.');
  }
  if (file.size <= 0 || file.size > MAX_ORIGINAL_BYTES) {
    throw new Error('Please choose a photo up to 50 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const origW = img.naturalWidth || img.width;
    const origH = img.naturalHeight || img.height;

    const scale = Math.min(1, PREVIEW_MAX_DIMENSION / Math.max(origW, origH));
    const previewW = Math.max(1, Math.round(origW * scale));
    const previewH = Math.max(1, Math.round(origH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = previewW;
    canvas.height = previewH;
    const ctx = canvas.getContext('2d');
    const previewDataUrl = ctx
      ? (ctx.drawImage(img, 0, 0, previewW, previewH), canvas.toDataURL('image/jpeg', 0.72))
      : await readFileAsDataUrl(file);

    return {
      originalFile: file,
      previewDataUrl,
      mimeType: normalizedType as PreparedPhotoPreview['mimeType'],
      fileName: file.name,
      originalByteSize: file.size,
      width: origW,
      height: origH,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
