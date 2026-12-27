import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  MapPin,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import type { FestivalEvent } from '../data/events';
import { SafeImage } from './SafeImage';

export interface RegistrationReceipt {
  registrationCode: string;
  eventCode?: string;
  eventSlug: string;
  eventTitle: string;
  category: string;
  scheduleDate: string;
  scheduleTime: string;
  venue: string;
  fullName: string;
  email: string;
  enrollmentNo: string;
  department: string;
  courseYear: string;
  participationMode: 'Solo' | 'Group';
  teamName: string;
  teamMembers: string[];
  entryDetails: string;
  accompaniment: string;
  instagramId?: string;
  hasPhoto?: boolean;
  driveFileUrl?: string;
  createdAt: string;
}

function formatSubmittedTimestamp(iso: string): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return 'Just now';
  return date.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  });
}

export function RegistrationConfirmationSlip({
  receipt,
  event,
}: {
  receipt: RegistrationReceipt;
  event: FestivalEvent;
}) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState(false);

  const eventCode = receipt.eventCode || event.code;
  const accompanistList = receipt.accompaniment
    ? receipt.accompaniment
        .split(';')
        .map((item) => item.trim())
        .filter(Boolean)
    : [];
  const roster = [
    { name: receipt.fullName, isLead: true },
    ...receipt.teamMembers.map((name) => ({ name, isLead: false })),
  ];

  useEffect(() => {
    let active = true;
    const payload = JSON.stringify({
      code: receipt.registrationCode,
      event: eventCode,
      enroll: receipt.enrollmentNo,
      name: receipt.fullName,
    });
    QRCode.toDataURL(payload, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [receipt.registrationCode, receipt.enrollmentNo, receipt.fullName, eventCode]);

  const handleDownloadPdf = () => {
    const previousTitle = document.title;
    document.title = `${receipt.registrationCode}-${receipt.eventSlug}`;
    const restore = () => {
      document.title = previousTitle;
    };
    window.addEventListener('afterprint', restore, { once: true });
    window.print();
    window.setTimeout(restore, 1500);
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(receipt.registrationCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setCopiedCode(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Screen-only confirmation callout + action bar */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-5 py-4">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
              Registration Confirmed &amp; Recorded
            </p>
            <p className="text-sm text-slate-200 mt-0.5">
              Save or print your official AAKANKSHA 2027 entry pass below for reporting desk verification.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-white/10 border border-white/15 rounded-xl hover:bg-white/15 transition-colors"
          >
            {copiedCode ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-300" />
                Copied Code
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy Code
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-950 bg-gradient-to-r from-amber-400 via-amber-300 to-yellow-300 rounded-xl hover:brightness-105 transition-all shadow-lg shadow-amber-500/20"
          >
            <Download className="w-4 h-4" />
            Download / Print Form (PDF)
          </button>
        </div>
      </div>

      {/* Printable & Screen Official Confirmation Document */}
      <article className="print-pass stage-glass border border-white/15 rounded-3xl overflow-hidden shadow-2xl">
        {/* Official Letterhead */}
        <div className="print-pass-header border-b border-white/10 bg-gradient-to-r from-violet-950/60 via-[#0F1020] to-amber-950/30 px-5 sm:px-8 py-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              <div className="print-logo-box w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white/10 border border-white/15 p-2 shrink-0 flex items-center justify-center">
                <SafeImage
                  src="/img/logo.png"
                  alt="AAKANKSHA 2027 Logo"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="space-y-0.5">
                <p className="print-muted text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-300">
                  Institute of Science · Banaras Hindu University
                </p>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                  AAKANKSHA 2027
                </h2>
                <p className="print-subtext text-xs text-slate-300">
                  Official Event Registration Confirmation Form &amp; Reporting Pass
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3.5 sm:justify-end">
              <div className="text-left sm:text-right space-y-1">
                <span className="print-status-pill inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-400/35">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Confirmed Entry
                </span>
                <div>
                  <p className="print-muted text-[10px] uppercase tracking-wider text-slate-400">
                    Registration Code
                  </p>
                  <p className="print-code-pill font-mono text-base sm:text-lg font-extrabold text-amber-300 tabular-nums">
                    {receipt.registrationCode}
                  </p>
                </div>
                <p className="print-muted text-[11px] text-slate-400">
                  Submitted: {formatSubmittedTimestamp(receipt.createdAt)} IST
                </p>
              </div>

              {qrDataUrl && (
                <div className="print-qr-box rounded-xl bg-white p-1.5 border border-slate-200 shrink-0 shadow-sm">
                  <img
                    src={qrDataUrl}
                    alt={`QR verification code for ${receipt.registrationCode}`}
                    className="w-20 h-20 sm:w-24 sm:h-24 block"
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Body Content */}
        <div className="p-5 sm:p-8 space-y-6">
          {/* Competition Summary Band */}
          <div className="print-section-box rounded-2xl border border-violet-400/25 bg-violet-500/10 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="print-badge font-mono font-bold px-2.5 py-0.5 rounded-lg bg-black/35 text-violet-200 border border-white/15">
                  {eventCode}
                </span>
                <span className="print-badge font-semibold px-2.5 py-0.5 rounded-lg bg-black/35 text-amber-300 border border-white/15">
                  {receipt.category}
                </span>
                <span className="print-badge font-semibold px-2.5 py-0.5 rounded-lg bg-black/35 text-slate-200 border border-white/15">
                  {receipt.participationMode} Event
                </span>
                {event.allottedMinutes !== null && (
                  <span className="print-badge inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-black/35 text-slate-200 border border-white/15 tabular-nums">
                    <Clock className="w-3 h-3" />
                    {event.allottedMinutes} mins max
                  </span>
                )}
              </div>
              <span className="print-muted text-[11px] font-medium text-slate-300">{event.phase}</span>
            </div>

            <h3 className="font-display text-xl sm:text-2xl font-bold text-white">
              {receipt.eventTitle}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-xs">
              <div className="flex items-start gap-2">
                <Calendar className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <p className="print-muted text-[11px] text-slate-400">Schedule Date</p>
                  <p className="font-semibold text-white">{receipt.scheduleDate}</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Clock className="w-4 h-4 text-fuchsia-400 shrink-0 mt-0.5" />
                <div>
                  <p className="print-muted text-[11px] text-slate-400">Reporting Info</p>
                  <p className="font-semibold text-white">
                    {receipt.scheduleTime || event.scheduleTime || '30 mins prior to round'}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-violet-400 shrink-0 mt-0.5" />
                <div>
                  <p className="print-muted text-[11px] text-slate-400">Venue</p>
                  <p className="font-semibold text-white">{receipt.venue}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Participant / Lead Details */}
          <div className="space-y-3">
            <h4 className="print-section-heading text-xs font-bold uppercase tracking-wider text-slate-400">
              {receipt.participationMode === 'Group'
                ? 'Group Leader & Institutional Details'
                : 'Participant & Institutional Details'}
            </h4>
            <div className="print-section-box rounded-2xl border border-white/10 bg-black/30 p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <p className="print-muted text-xs text-slate-400">Full Name</p>
                <p className="font-semibold text-white mt-0.5">{receipt.fullName}</p>
              </div>
              <div>
                <p className="print-muted text-xs text-slate-400">BHU Enrollment Number</p>
                <p className="font-mono text-base font-bold text-amber-300 tabular-nums mt-0.5">
                  {receipt.enrollmentNo}
                </p>
              </div>
              <div>
                <p className="print-muted text-xs text-slate-400">BHU Email Address</p>
                <p className="text-slate-200 break-all mt-0.5">{receipt.email}</p>
              </div>
              <div>
                <p className="print-muted text-xs text-slate-400">Department &amp; Course / Year</p>
                <p className="text-slate-200 mt-0.5">
                  {receipt.department} · {receipt.courseYear}
                </p>
              </div>
              {receipt.instagramId && (
                <div>
                  <p className="print-muted text-xs text-slate-400">Instagram ID</p>
                  <p className="text-fuchsia-300 font-medium mt-0.5">{receipt.instagramId}</p>
                </div>
              )}
              {receipt.hasPhoto && (
                <div>
                  <p className="print-muted text-xs text-slate-400">Entry Photo</p>
                  <p className="text-emerald-300 font-semibold mt-0.5">
                    Photo Submitted &amp; Saved ✓
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Group Roster (if Group) */}
          {receipt.participationMode === 'Group' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="print-section-heading text-xs font-bold uppercase tracking-wider text-slate-400 inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-violet-400" />
                  Group Roster ({roster.length} Participants)
                </h4>
                {receipt.teamName && (
                  <span className="print-badge px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-violet-500/20 text-violet-200 border border-violet-400/30">
                    Team: {receipt.teamName}
                  </span>
                )}
              </div>
              <div className="print-section-box rounded-2xl border border-white/10 bg-black/30 p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {roster.map((member, index) => (
                  <div
                    key={`${member.name}-${index}`}
                    className="print-subrow flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2"
                  >
                    <span className="text-slate-200 font-medium">
                      <span className="print-muted font-mono text-slate-400 mr-1.5">
                        #{index + 1}
                      </span>
                      {member.name}
                    </span>
                    {member.isLead && (
                      <span className="print-badge text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-400/20 text-amber-300">
                        Leader
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Accompanists (Solo or Group) */}
          {accompanistList.length > 0 && (
            <div className="space-y-3">
              <h4 className="print-section-heading text-xs font-bold uppercase tracking-wider text-slate-400">
                Registered Accompanists ({accompanistList.length})
              </h4>
              <div className="print-section-box rounded-2xl border border-white/10 bg-black/30 p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {accompanistList.map((entry, idx) => (
                  <div
                    key={`${entry}-${idx}`}
                    className="print-subrow rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-slate-200 font-medium"
                  >
                    <span className="print-muted font-mono text-slate-400 mr-1.5">#{idx + 1}</span>
                    {entry}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Rules Summary + Verification Strip */}
          <div className="print-section-box rounded-2xl border border-white/10 bg-black/25 p-4 sm:p-5 space-y-3">
            <h4 className="print-section-heading text-xs font-bold uppercase tracking-wider text-amber-300">
              Important Reporting Instructions &amp; Rules
            </h4>
            <ol className="space-y-1.5 text-xs text-slate-300 list-decimal list-inside leading-relaxed">
              <li>
                Carry your original valid Banaras Hindu University Student ID Card / Passbook (and accompanists&apos; BHU IDs if applicable) at the venue.
              </li>
              {event.rules.slice(0, 5).map((rule, i) => (
                <li key={i}>{rule}</li>
              ))}
            </ol>

            {/* Sign-off boxes for printed physical slip */}
            <div className="hidden print:grid grid-cols-2 gap-8 pt-6 mt-4 border-t border-slate-300 text-[11px] text-slate-600">
              <div className="pt-8 border-t border-dashed border-slate-400 text-center">
                Participant / Lead Signature
              </div>
              <div className="pt-8 border-t border-dashed border-slate-400 text-center">
                AAKANKSHA 2027 Desk Coordinator Verification
              </div>
            </div>
          </div>
        </div>
      </article>

      {/* Bottom screen actions */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 pt-1">
        <Link
          to="/events"
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-violet-600 rounded-xl hover:bg-violet-500 transition-colors"
        >
          <Sparkles className="w-4 h-4" />
          Browse &amp; Register for Another Event
        </Link>
        <p className="text-xs text-slate-400">
          Tip: Click &ldquo;Download / Print Form (PDF)&rdquo; and choose <strong>Save as PDF</strong>.
        </p>
      </div>
    </div>
  );
}
