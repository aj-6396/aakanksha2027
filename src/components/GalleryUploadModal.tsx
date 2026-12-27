import { useEffect, useState, type FormEvent } from 'react';
import { Camera, CheckCircle2, Upload, X } from 'lucide-react';
import { TurnstileWidget } from './TurnstileWidget';
import {
  prepareCompressedGalleryPhoto,
  readFileAsDataUrl,
  type PreparedGalleryPhoto,
} from '../lib/imageUpload';
import { getPublicSupabaseClient } from '../lib/supabasePublic';

function formatByteSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function GalleryUploadModal({ onClose }: { onClose: () => void }) {
  const [uploaderName, setUploaderName] = useState('');
  const [caption, setCaption] = useState('');
  const [photo, setPhoto] = useState<PreparedGalleryPhoto | null>(null);
  const [processing, setProcessing] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetSignal, setTurnstileResetSignal] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadedInfo, setUploadedInfo] = useState<{ fileName: string; driveFileUrl?: string } | null>(
    null
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSelectFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setProcessing(true);
    try {
      const prepared = await prepareCompressedGalleryPhoto(file);
      setPhoto(prepared);
    } catch (err) {
      setPhoto(null);
      setError(err instanceof Error ? err.message : 'Could not compress image file.');
    } finally {
      setProcessing(false);
    }
  };

  const resetForm = () => {
    setUploaderName('');
    setCaption('');
    setPhoto(null);
    setTurnstileToken('');
    setTurnstileResetSignal((k) => k + 1);
    setError(null);
    setUploadedInfo(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!photo?.compressedFile) {
      setError('Please select a photo (JPG, PNG, or WebP) to upload.');
      return;
    }
    if (!turnstileToken) {
      setError('Please complete the human verification check to confirm you are not a bot.');
      return;
    }

    setUploading(true);
    try {
      const initRes = await fetch('/api/gallery/upload-init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          turnstileToken,
          mimeType: photo.mimeType,
          fileSize: photo.compressedByteSize,
        }),
      });
      const initData = (await initRes.json()) as {
        directUploadAvailable?: boolean;
        storagePath?: string;
        signedToken?: string;
        proofToken?: string;
        error?: string;
      };
      setTurnstileToken('');
      setTurnstileResetSignal((k) => k + 1);

      if (!initRes.ok || !initData.proofToken) {
        setError(initData.error || 'Could not verify upload permission.');
        return;
      }

      const supa = await getPublicSupabaseClient();
      let uploadPayload: Record<string, unknown>;

      if (
        initData.directUploadAvailable &&
        initData.storagePath &&
        initData.signedToken &&
        supa
      ) {
        const { error: storageErr } = await supa.storage
          .from('face-of-the-fest')
          .uploadToSignedUrl(initData.storagePath, initData.signedToken, photo.compressedFile, {
            contentType: photo.mimeType,
          });
        if (storageErr) {
          setError('Could not transfer photo to upload buffer. Please try again.');
          return;
        }
        uploadPayload = {
          uploaderName: uploaderName.trim(),
          caption: caption.trim(),
          photoStoragePath: initData.storagePath,
          photoProofToken: initData.proofToken,
        };
      } else {
        if (photo.compressedByteSize > 2_800_000) {
          setError('Compressed file still exceeds inline upload limit; please try another photo.');
          return;
        }
        const dataUrl = await readFileAsDataUrl(photo.compressedFile);
        uploadPayload = {
          uploaderName: uploaderName.trim(),
          caption: caption.trim(),
          photoStoragePath: '',
          photoProofToken: initData.proofToken,
          photo: { dataUrl, mimeType: photo.mimeType },
        };
      }

      const saveRes = await fetch('/api/gallery/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(uploadPayload),
      });
      const saveData = (await saveRes.json()) as {
        ok?: boolean;
        fileName?: string;
        driveFileUrl?: string;
        error?: string;
      };
      if (!saveRes.ok || !saveData.ok) {
        setError(saveData.error || 'Could not upload photo to Google Drive.');
        return;
      }

      setUploadedInfo({
        fileName: saveData.fileName || photo.fileName,
        driveFileUrl: saveData.driveFileUrl,
      });
    } catch {
      setTurnstileToken('');
      setTurnstileResetSignal((k) => k + 1);
      setError('Network error while uploading photo. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm bg-black/40 border border-white/15 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Upload Photo to AAKANKSHA Gallery"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto stage-glass bg-[#0D0E1B] border border-white/15 rounded-2xl p-5 sm:p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-400/30 flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4 text-amber-300" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Share a Moment to Gallery
              </h2>
              <p className="text-xs text-slate-400">
                Automatically compressed for fast upload &amp; viewing in AAKANKSHA 2027 Drive Gallery.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close gallery uploader"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {uploadedInfo ? (
          <div className="space-y-4 py-2 text-center">
            <CheckCircle2 className="w-11 h-11 text-emerald-400 mx-auto" />
            <div className="space-y-1">
              <h3 className="font-display text-xl font-bold text-white">
                Photo Uploaded to Gallery!
              </h3>
              <p className="text-xs text-slate-300">
                Saved to AAKANKSHA 2027 Google Drive Gallery as{' '}
                <span className="font-mono text-amber-300 break-all">{uploadedInfo.fileName}</span>.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={resetForm}
                className="px-4 py-2.5 text-xs font-semibold text-slate-950 bg-amber-400 rounded-xl hover:bg-amber-300"
              >
                Upload Another Photo
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 text-xs font-semibold text-white bg-white/10 border border-white/15 rounded-xl hover:bg-white/15"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            {error && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/30 text-rose-200"
              >
                {error}
              </div>
            )}

            <div className="space-y-2">
              <label htmlFor="home-gallery-file" className="block font-semibold text-slate-300">
                Select Photo (JPG, PNG, or WebP) *
              </label>
              {!photo ? (
                <label
                  htmlFor="home-gallery-file"
                  className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-white/20 bg-black/40 px-4 py-6 text-center cursor-pointer hover:border-amber-400/50 transition-colors"
                >
                  <Upload className="w-6 h-6 text-amber-300" />
                  <span className="text-xs font-semibold text-white">
                    {processing ? 'Compressing & preparing preview...' : 'Tap or click to choose image'}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Auto-compressed up to 1920px JPEG (accepts files up to 50 MB)
                  </span>
                  <input
                    id="home-gallery-file"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handleSelectFile(e.target.files?.[0])}
                    className="sr-only"
                  />
                </label>
              ) : (
                <div className="flex items-center gap-3.5 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3">
                  <img
                    src={photo.previewDataUrl}
                    alt="Selected gallery photo preview"
                    className="w-20 h-20 rounded-xl object-cover border border-white/15 shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-xs font-semibold text-white truncate">{photo.fileName}</p>
                    <p className="text-[11px] text-emerald-300">
                      Compressed ({photo.width}×{photo.height} ·{' '}
                      {formatByteSize(photo.compressedByteSize)} from{' '}
                      {formatByteSize(photo.originalByteSize)})
                    </p>
                    <button
                      type="button"
                      onClick={() => setPhoto(null)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-rose-500/20 text-rose-200 hover:bg-rose-500/30"
                    >
                      <X className="w-3 h-3" /> Change / Remove
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="home-gallery-name" className="block font-semibold text-slate-300">
                  Your Name (optional)
                </label>
                <input
                  id="home-gallery-name"
                  type="text"
                  maxLength={60}
                  value={uploaderName}
                  onChange={(e) => setUploaderName(e.target.value)}
                  placeholder="e.g., Rohan / Guest"
                  className={inputClass}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="home-gallery-caption" className="block font-semibold text-slate-300">
                  Caption / Event (optional)
                </label>
                <input
                  id="home-gallery-caption"
                  type="text"
                  maxLength={140}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="e.g., Solo Dance Finals"
                  className={inputClass}
                />
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-black/35 border border-white/10 space-y-2">
              <p className="text-xs font-semibold text-white">Bot Protection Check *</p>
              <TurnstileWidget
                onTokenChange={setTurnstileToken}
                resetSignal={turnstileResetSignal}
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 text-xs font-semibold text-slate-300 bg-white/5 border border-white/15 rounded-xl hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploading}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-slate-950 bg-gradient-to-r from-amber-400 to-yellow-300 rounded-xl hover:brightness-105 disabled:opacity-60"
              >
                <Upload className="w-4 h-4" />
                {uploading ? 'Uploading to Drive...' : 'Upload to Gallery'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
