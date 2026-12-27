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
const GALLERY_MAX_DIMENSION = 1920;
const GALLERY_TARGET_BYTES = 1_800_000;

export interface PreparedGalleryPhoto {
  compressedFile: File;
  previewDataUrl: string;
  mimeType: 'image/jpeg';
  fileName: string;
  originalByteSize: number;
  compressedByteSize: number;
  width: number;
  height: number;
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Could not compress image in browser.'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      quality
    );
  });
}

function renderResizedJpegCanvas(
  img: HTMLImageElement,
  maxDimension: number
): { canvas: HTMLCanvasElement; width: number; height: number } {
  const origW = img.naturalWidth || img.width;
  const origH = img.naturalHeight || img.height;
  const scale = Math.min(1, maxDimension / Math.max(origW, origH));
  const width = Math.max(1, Math.round(origW * scale));
  const height = Math.max(1, Math.round(origH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize image compressor.');
  }
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  return { canvas, width, height };
}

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

/**
 * Resizes and compresses a gallery photo in the browser (max 1920px side, JPEG <= ~1.8 MB)
 * so visitor gallery uploads stay compact and fast without shrinking Face of the Fest originals.
 */
export async function prepareCompressedGalleryPhoto(file: File): Promise<PreparedGalleryPhoto> {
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
    let rendered = renderResizedJpegCanvas(img, GALLERY_MAX_DIMENSION);
    let compressedBlob = await canvasToJpegBlob(rendered.canvas, 0.82);

    for (const quality of [0.72, 0.62, 0.52]) {
      if (compressedBlob.size <= GALLERY_TARGET_BYTES) break;
      compressedBlob = await canvasToJpegBlob(rendered.canvas, quality);
    }

    if (compressedBlob.size > GALLERY_TARGET_BYTES && Math.max(rendered.width, rendered.height) > 1440) {
      rendered = renderResizedJpegCanvas(img, 1440);
      compressedBlob = await canvasToJpegBlob(rendered.canvas, 0.72);
    }

    const previewRendered = renderResizedJpegCanvas(img, PREVIEW_MAX_DIMENSION);
    const previewDataUrl = previewRendered.canvas.toDataURL('image/jpeg', 0.72);

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'gallery-photo';
    const compressedFileName = `${baseName}.jpg`;
    const compressedFile = new File([compressedBlob], compressedFileName, {
      type: 'image/jpeg',
      lastModified: file.lastModified || Date.now(),
    });

    return {
      compressedFile,
      previewDataUrl,
      mimeType: 'image/jpeg',
      fileName: compressedFileName,
      originalByteSize: file.size,
      compressedByteSize: compressedFile.size,
      width: rendered.width,
      height: rendered.height,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
