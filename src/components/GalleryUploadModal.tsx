import { useEffect, useState, type FormEvent } from 'react';
import { Camera, CheckCircle2, Plus, Trash2, Upload, X } from 'lucide-react';
import { TurnstileWidget } from './TurnstileWidget';
import {
  prepareCompressedGalleryPhoto,
  readFileAsDataUrl,
  type PreparedGalleryPhoto,
} from '../lib/imageUpload';
import { getPublicSupabaseClient } from '../lib/supabasePublic';

interface QueuedGalleryPhoto extends PreparedGalleryPhoto {
  id: string;
  status: 'pending' | 'uploading' | 'done' | 'error';
  errorMsg?: string;
  savedFileName?: string;
}

interface UploadTicket {
  directUploadAvailable: boolean;
  storagePath?: string;
  signedToken?: string;
  proofToken: string;
}

function formatByteSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function GalleryUploadModal({ onClose }: { onClose: () => void }) {
  const [uploaderName, setUploaderName] = useState('');
  const [caption, setCaption] = useState('');
  const [photos, setPhotos] = useState<QueuedGalleryPhoto[]>([]);
  const [processingCount, setProcessingCount] = useState<{ done: number; total: number } | null>(
    null
  );
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetSignal, setTurnstileResetSignal] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedFiles, setSavedFiles] = useState<string[]>([]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !uploading) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, uploading]);

  const handleSelectFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const selected = Array.from(fileList);
    setError(null);
    setProcessingCount({ done: 0, total: selected.length });

    const nextItems: QueuedGalleryPhoto[] = [];
    const failedNames: string[] = [];

    for (let i = 0; i < selected.length; i++) {
      const file = selected[i];
      try {
        const prepared = await prepareCompressedGalleryPhoto(file);
        nextItems.push({
          ...prepared,
          id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 8)}`,
          status: 'pending',
        });
      } catch {
        failedNames.push(file.name);
      }
      setProcessingCount({ done: i + 1, total: selected.length });
    }

    if (nextItems.length > 0) {
      setPhotos((prev) => [...prev, ...nextItems]);
    }
    if (failedNames.length > 0) {
      setError(
        `Skipped unsupported or invalid file(s): ${failedNames.slice(0, 4).join(', ')}${
          failedNames.length > 4 ? ` (+${failedNames.length - 4} more)` : ''
        }. Only JPG, PNG, or WebP up to 50 MB are allowed.`
      );
    }
    setProcessingCount(null);
  };

  const removePhoto = (id: string) => {
    if (uploading) return;
    setPhotos((prev) => prev.filter((item) => item.id !== id));
  };

  const resetForm = () => {
    setUploaderName('');
    setCaption('');
    setPhotos([]);
    setTurnstileToken('');
    setTurnstileResetSignal((k) => k + 1);
    setError(null);
    setUploadProgress(null);
    setSavedFiles([]);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = uploaderName.trim();
    if (trimmedName.length < 2) {
      setError('Please enter your name (at least 2 characters).');
      return;
    }

    const pendingItems = photos.filter((p) => p.status !== 'done');
    if (pendingItems.length === 0) {
      setError('Please select at least one photo (JPG, PNG, or WebP) to upload.');
      return;
    }
    if (!turnstileToken) {
      setError('Please complete the human verification check to confirm you are not a bot.');
      return;
    }

    setUploading(true);
    setUploadProgress({ done: 0, total: pendingItems.length });
    const newlySaved: string[] = [];

    try {
      const initRes = await fetch('/api/gallery/upload-init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          turnstileToken,
          files: pendingItems.map((item) => ({
            mimeType: item.mimeType,
            fileSize: item.compressedByteSize,
          })),
        }),
      });
      const initData = (await initRes.json()) as {
        uploads?: UploadTicket[];
        directUploadAvailable?: boolean;
        storagePath?: string;
        signedToken?: string;
        proofToken?: string;
        error?: string;
      };
      setTurnstileToken('');
      setTurnstileResetSignal((k) => k + 1);

      const tickets: UploadTicket[] = Array.isArray(initData.uploads)
        ? initData.uploads
        : initData.proofToken
        ? [
            {
              directUploadAvailable: Boolean(initData.directUploadAvailable),
              storagePath: initData.storagePath,
              signedToken: initData.signedToken,
              proofToken: initData.proofToken,
            },
          ]
        : [];

      if (!initRes.ok || tickets.length !== pendingItems.length) {
        setError(initData.error || 'Could not verify upload permission.');
        return;
      }

      const supa = await getPublicSupabaseClient();
      let failedCount = 0;

      for (let i = 0; i < pendingItems.length; i++) {
        const item = pendingItems[i];
        const ticket = tickets[i];

        setPhotos((prev) =>
          prev.map((p) => (p.id === item.id ? { ...p, status: 'uploading', errorMsg: undefined } : p))
        );

        try {
          let uploadPayload: Record<string, unknown>;
          if (
            ticket.directUploadAvailable &&
            ticket.storagePath &&
            ticket.signedToken &&
            supa
          ) {
            const { error: storageErr } = await supa.storage
              .from('face-of-the-fest')
              .uploadToSignedUrl(ticket.storagePath, ticket.signedToken, item.compressedFile, {
                contentType: item.mimeType,
              });
            if (storageErr) {
              throw new Error('Could not transfer photo to upload buffer.');
            }
            uploadPayload = {
              uploaderName: trimmedName,
              caption: caption.trim(),
              photoStoragePath: ticket.storagePath,
              photoProofToken: ticket.proofToken,
            };
          } else {
            if (item.compressedByteSize > 2_800_000) {
              throw new Error('Compressed photo exceeds inline limit; please try again.');
            }
            const dataUrl = await readFileAsDataUrl(item.compressedFile);
            uploadPayload = {
              uploaderName: trimmedName,
              caption: caption.trim(),
              photoStoragePath: '',
              photoProofToken: ticket.proofToken,
              photo: { dataUrl, mimeType: item.mimeType },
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
            error?: string;
          };
          if (!saveRes.ok || !saveData.ok) {
            throw new Error(saveData.error || 'Could not save photo to Google Drive.');
          }

          const savedName = saveData.fileName || item.fileName;
          newlySaved.push(savedName);
          setPhotos((prev) =>
            prev.map((p) =>
              p.id === item.id ? { ...p, status: 'done', savedFileName: savedName } : p
            )
          );
        } catch (itemErr) {
          failedCount++;
          const msg = itemErr instanceof Error ? itemErr.message : 'Upload failed.';
          setPhotos((prev) =>
            prev.map((p) => (p.id === item.id ? { ...p, status: 'error', errorMsg: msg } : p))
          );
        }

        setUploadProgress({ done: i + 1, total: pendingItems.length });
      }

      if (failedCount === 0) {
        setSavedFiles((prev) => [...prev, ...newlySaved]);
      } else {
        setError(
          `${newlySaved.length} photo(s) saved, ${failedCount} failed. Fix or retry the remaining photo(s) below.`
        );
      }
    } catch {
      setTurnstileToken('');
      setTurnstileResetSignal((k) => k + 1);
      setError('Network error while uploading photos. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const totalCompressed = photos.reduce((sum, p) => sum + p.compressedByteSize, 0);
  const totalOriginal = photos.reduce((sum, p) => sum + p.originalByteSize, 0);
  const pendingCount = photos.filter((p) => p.status !== 'done').length;
  const allUploaded = savedFiles.length > 0 && pendingCount === 0;

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm bg-black/40 border border-white/15 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Upload Photos to AAKANKSHA Gallery"
      onClick={(e) => {
        if (e.target === e.currentTarget && !uploading) onClose();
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
                Share Moments to Gallery
              </h2>
              <p className="text-xs text-slate-400">
                Select one or multiple photos — automatically compressed before saving to Drive Gallery.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={uploading}
            onClick={onClose}
            aria-label="Close gallery uploader"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {allUploaded ? (
          <div className="space-y-4 py-2 text-center">
            <CheckCircle2 className="w-11 h-11 text-emerald-400 mx-auto" />
            <div className="space-y-1">
              <h3 className="font-display text-xl font-bold text-white">
                {savedFiles.length === 1
                  ? 'Photo Uploaded to Gallery!'
                  : `${savedFiles.length} Photos Uploaded to Gallery!`}
              </h3>
              <p className="text-xs text-slate-300">
                Saved to AAKANKSHA 2027 Google Drive Gallery.
              </p>
            </div>
            <div className="max-h-36 overflow-y-auto rounded-xl bg-black/40 border border-white/10 p-3 text-left space-y-1">
              {savedFiles.map((fileName, index) => (
                <p key={`${fileName}-${index}`} className="text-[11px] font-mono text-amber-300 truncate">
                  {index + 1}. {fileName}
                </p>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={resetForm}
                className="px-4 py-2.5 text-xs font-semibold text-slate-950 bg-amber-400 rounded-xl hover:bg-amber-300"
              >
                Upload More Photos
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="home-gallery-name" className="block font-semibold text-slate-300">
                  Your Name *
                </label>
                <input
                  id="home-gallery-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={60}
                  disabled={uploading}
                  value={uploaderName}
                  onChange={(e) => setUploaderName(e.target.value)}
                  placeholder="Enter your full name"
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
                  disabled={uploading}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="e.g., Solo Dance Finals"
                  className={inputClass}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="home-gallery-file" className="block font-semibold text-slate-300">
                  Select Photos (JPG, PNG, or WebP) *
                </label>
                {photos.length > 0 && !uploading && (
                  <button
                    type="button"
                    onClick={() => setPhotos([])}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-300 hover:text-rose-200"
                  >
                    <Trash2 className="w-3 h-3" /> Clear All
                  </button>
                )}
              </div>

              <label
                htmlFor="home-gallery-file"
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-white/20 bg-black/40 px-4 py-5 text-center cursor-pointer hover:border-amber-400/50 transition-colors"
              >
                {photos.length === 0 ? (
                  <Upload className="w-6 h-6 text-amber-300" />
                ) : (
                  <Plus className="w-5 h-5 text-amber-300" />
                )}
                <span className="text-xs font-semibold text-white">
                  {processingCount
                    ? `Compressing ${processingCount.done} / ${processingCount.total}...`
                    : photos.length === 0
                    ? 'Tap or click to select one or multiple photos'
                    : 'Add more photos'}
                </span>
                <span className="text-[11px] text-slate-400">
                  Multiple selection enabled · auto-compressed up to 1920px JPEG
                </span>
                <input
                  id="home-gallery-file"
                  type="file"
                  multiple
                  disabled={uploading || Boolean(processingCount)}
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    void handleSelectFiles(e.target.files);
                    e.target.value = '';
                  }}
                  className="sr-only"
                />
              </label>

              {photos.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-emerald-300 px-1">
                    <span>
                      {photos.length} {photos.length === 1 ? 'photo' : 'photos'} ready (
                      {formatByteSize(totalCompressed)} compressed from{' '}
                      {formatByteSize(totalOriginal)})
                    </span>
                    {uploadProgress && (
                      <span className="text-amber-300 font-semibold">
                        {uploadProgress.done} / {uploadProgress.total} processed
                      </span>
                    )}
                  </div>

                  <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                    {photos.map((item) => (
                      <div
                        key={item.id}
                        className={`flex items-center gap-3 rounded-xl border p-2.5 ${
                          item.status === 'done'
                            ? 'border-emerald-400/35 bg-emerald-500/10'
                            : item.status === 'error'
                            ? 'border-rose-400/40 bg-rose-500/10'
                            : 'border-white/15 bg-black/40'
                        }`}
                      >
                        <img
                          src={item.previewDataUrl}
                          alt={item.fileName}
                          className="w-12 h-12 rounded-lg object-cover border border-white/15 shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="text-xs font-semibold text-white truncate">
                            {item.fileName}
                          </p>
                          <p className="text-[11px] text-slate-300">
                            {item.width}×{item.height} · {formatByteSize(item.compressedByteSize)}
                          </p>
                          {item.status === 'uploading' && (
                            <p className="text-[10px] font-semibold text-amber-300">
                              Uploading to Drive...
                            </p>
                          )}
                          {item.status === 'done' && (
                            <p className="text-[10px] font-semibold text-emerald-300">
                              Saved to Gallery Drive
                            </p>
                          )}
                          {item.status === 'error' && (
                            <p className="text-[10px] font-semibold text-rose-300">
                              {item.errorMsg || 'Failed to upload'}
                            </p>
                          )}
                        </div>
                        {!uploading && item.status !== 'done' && (
                          <button
                            type="button"
                            onClick={() => removePhoto(item.id)}
                            aria-label={`Remove ${item.fileName}`}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-200 hover:bg-rose-500/20 shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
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
                disabled={uploading}
                onClick={onClose}
                className="px-4 py-2.5 text-xs font-semibold text-slate-300 bg-white/5 border border-white/15 rounded-xl hover:bg-white/10 disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploading || Boolean(processingCount)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-slate-950 bg-gradient-to-r from-amber-400 to-yellow-300 rounded-xl hover:brightness-105 disabled:opacity-60"
              >
                <Upload className="w-4 h-4" />
                {uploading
                  ? uploadProgress
                    ? `Uploading ${Math.min(uploadProgress.done + 1, uploadProgress.total)} of ${uploadProgress.total}...`
                    : 'Uploading to Drive...'
                  : pendingCount > 1
                  ? `Upload ${pendingCount} Photos to Gallery`
                  : 'Upload to Gallery'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
