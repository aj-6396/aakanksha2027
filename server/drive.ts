import { cleanText, randomCodeSuffix } from './utils.ts';

export const DEFAULT_FACE_FEST_FOLDER_ID = '1Xzc2yGe2k4AAOHGwV50hK97ILiFaSkym';
export const DEFAULT_GALLERY_FOLDER_ID = '1u4W1OAS2E_X3N-pJqOSIUOhom1lQKe14';

export interface DetectedImage {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  ext: 'jpg' | 'png' | 'webp';
}

/** Verifies binary image magic bytes (never trusts client-supplied Content-Type alone). */
export function detectImageType(buf: Buffer): DetectedImage | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mimeType: 'image/jpeg', ext: 'jpg' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mimeType: 'image/png', ext: 'png' };
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mimeType: 'image/webp', ext: 'webp' };
  }
  return null;
}

/** Builds a safe participant-first filename like Ananya_Mishra_452189_AAK27-MSC01-AB12.jpg. */
export function buildParticipantPhotoFilename(
  fullName: string,
  enrollmentNo: string,
  registrationCode: string,
  ext: string
): string {
  const safeName = cleanText(fullName, 60)
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'Participant';
  const safeRoll = cleanText(enrollmentNo, 20).replace(/[^a-zA-Z0-9]+/g, '') || 'ID';
  const safeCode = cleanText(registrationCode, 32).replace(/[^a-zA-Z0-9-]+/g, '') || 'REG';
  const safeExt = ext === 'png' || ext === 'webp' ? ext : 'jpg';
  return `${safeName}_${safeRoll}_${safeCode}.${safeExt}`;
}

export function buildGalleryPhotoFilename(uploaderName: string, ext: string): string {
  const safeUploader =
    cleanText(uploaderName, 40)
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'Guest';
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const safeExt = ext === 'png' || ext === 'webp' ? ext : 'jpg';
  return `Gallery_${datePart}_${safeUploader}_${randomCodeSuffix()}.${safeExt}`;
}

export function getFaceFestFolderId(): string {
  return process.env.GOOGLE_DRIVE_FACE_FEST_FOLDER_ID?.trim() || DEFAULT_FACE_FEST_FOLDER_ID;
}

export function getGalleryFolderId(): string {
  return process.env.GOOGLE_DRIVE_GALLERY_FOLDER_ID?.trim() || DEFAULT_GALLERY_FOLDER_ID;
}

export function isGoogleDriveConfigured(): boolean {
  if (process.env.GOOGLE_DRIVE_WEBHOOK_URL?.trim()) return true;
  return Boolean(
    process.env.GOOGLE_DRIVE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_DRIVE_CLIENT_SECRET?.trim() &&
      process.env.GOOGLE_DRIVE_REFRESH_TOKEN?.trim()
  );
}

async function getOAuthAccessToken(): Promise<string> {
  const clientId = process.env.GOOGLE_DRIVE_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.GOOGLE_DRIVE_CLIENT_SECRET?.trim() || '';
  const refreshToken = process.env.GOOGLE_DRIVE_REFRESH_TOKEN?.trim() || '';
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error('Google Drive OAuth credentials are incomplete.');
  }

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  const data = (await res.json()) as { access_token?: string; error?: string };
  if (!res.ok || !data.access_token) {
    throw new Error(data.error || 'Failed to refresh Google Drive access token.');
  }
  return data.access_token;
}

export async function uploadPhotoToGoogleDrive(params: {
  buffer: Buffer;
  mimeType: string;
  filename: string;
  folderId?: string;
  description?: string;
  signedDownloadUrl?: string;
  participant?: {
    fullName: string;
    enrollmentNo: string;
    email: string;
    instagramId: string;
    registrationCode: string;
  };
}): Promise<{ fileId: string; webViewLink: string } | null> {
  const folderId = params.folderId?.trim() || getFaceFestFolderId();
  const webhookUrl = process.env.GOOGLE_DRIVE_WEBHOOK_URL?.trim();

  if (webhookUrl) {
    const useUrlFetch = Boolean(params.signedDownloadUrl && params.buffer.length > 14_000_000);
    const res = await fetch(webhookUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        secret: process.env.GOOGLE_DRIVE_WEBHOOK_SECRET?.trim() || '',
        folderId,
        filename: params.filename,
        mimeType: params.mimeType,
        ...(useUrlFetch
          ? { fileUrl: params.signedDownloadUrl }
          : { base64Data: params.buffer.toString('base64'), fileUrl: params.signedDownloadUrl || '' }),
        ...(params.participant ? { participant: params.participant } : {}),
        ...(params.description ? { description: params.description } : {}),
      }),
    });
    const text = await res.text();
    let parsed: { ok?: boolean; fileId?: string; webViewLink?: string; error?: string } = {};
    try {
      parsed = JSON.parse(text) as typeof parsed;
    } catch {
      throw new Error(`Google Drive webhook returned non-JSON (${res.status}).`);
    }
    if (!res.ok || !parsed.ok || !parsed.fileId) {
      throw new Error(parsed.error || `Google Drive webhook failed (${res.status}).`);
    }
    return {
      fileId: parsed.fileId,
      webViewLink: parsed.webViewLink || `https://drive.google.com/file/d/${parsed.fileId}/view`,
    };
  }

  if (
    process.env.GOOGLE_DRIVE_CLIENT_ID?.trim() &&
    process.env.GOOGLE_DRIVE_CLIENT_SECRET?.trim() &&
    process.env.GOOGLE_DRIVE_REFRESH_TOKEN?.trim()
  ) {
    const accessToken = await getOAuthAccessToken();
    const defaultDescription = params.participant
      ? `AAKANKSHA 2027 Face of the Fest | ${params.participant.fullName} | Roll: ${params.participant.enrollmentNo} | IG: ${params.participant.instagramId} | Code: ${params.participant.registrationCode}`
      : 'AAKANKSHA 2027 Gallery Photo Upload';
    const metadataJson = JSON.stringify({
      name: params.filename,
      parents: [folderId],
      description: params.description || defaultDescription,
    });

    // Resumable upload handles uncompressed original photos of any size cleanly
    const initRes = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,webViewLink',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Type': params.mimeType,
          'X-Upload-Content-Length': String(params.buffer.length),
        },
        body: metadataJson,
      }
    );
    const uploadLocation = initRes.headers.get('location');
    if (!initRes.ok || !uploadLocation) {
      throw new Error(`Google Drive resumable upload init failed (${initRes.status}).`);
    }

    const putRes = await fetch(uploadLocation, {
      method: 'PUT',
      headers: {
        'Content-Type': params.mimeType,
        'Content-Length': String(params.buffer.length),
      },
      body: new Uint8Array(params.buffer),
    });
    const data = (await putRes.json()) as {
      id?: string;
      webViewLink?: string;
      error?: { message?: string };
    };
    if (!putRes.ok || !data.id) {
      throw new Error(data.error?.message || `Google Drive API upload failed (${putRes.status}).`);
    }
    return {
      fileId: data.id,
      webViewLink: data.webViewLink || `https://drive.google.com/file/d/${data.id}/view`,
    };
  }

  return null;
}

export function getGoogleDriveDirectDownloadUrl(fileId: string): string {
  return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
}

export async function downloadPhotoFromGoogleDrive(fileId: string): Promise<Buffer | null> {
  if (!fileId) return null;

  const webhookUrl = process.env.GOOGLE_DRIVE_WEBHOOK_URL?.trim();
  if (webhookUrl) {
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'download',
          secret: process.env.GOOGLE_DRIVE_WEBHOOK_SECRET?.trim() || '',
          fileId,
        }),
      });
      const text = await res.text();
      const parsed = JSON.parse(text) as { ok?: boolean; base64Data?: string };
      if (res.ok && parsed.ok && typeof parsed.base64Data === 'string' && parsed.base64Data) {
        return Buffer.from(parsed.base64Data, 'base64');
      }
    } catch {
      // Fallback to OAuth2 if configured
    }
  }

  if (
    !process.env.GOOGLE_DRIVE_CLIENT_ID?.trim() ||
    !process.env.GOOGLE_DRIVE_CLIENT_SECRET?.trim() ||
    !process.env.GOOGLE_DRIVE_REFRESH_TOKEN?.trim()
  ) {
    return null;
  }
  const accessToken = await getOAuthAccessToken();
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) return null;
  return Buffer.from(await res.arrayBuffer());
}
