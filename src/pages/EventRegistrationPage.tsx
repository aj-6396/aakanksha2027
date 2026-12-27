import { useState, useEffect, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  Plus,
  Printer,
  Trash2,
  Users,
} from 'lucide-react';
import { BHU_DEPARTMENTS, COURSE_YEARS, FESTIVAL_EVENTS } from '../data/events';
import { useEvents } from '../hooks/useEvents';
import { SafeImage } from '../components/SafeImage';
import { TurnstileWidget } from '../components/TurnstileWidget';

interface RegistrationReceipt {
  registrationCode: string;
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
  createdAt: string;
}

export function EventRegistrationPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { events } = useEvents();

  const event =
    events.find((e) => e.slug === slug) ||
    FESTIVAL_EVENTS.map((e) => ({
      ...e,
      registeredCount: 0,
      registrationOpen: e.registrationOpen ?? false,
    })).find((e) => e.slug === slug);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [enrollmentNo, setEnrollmentNo] = useState('');
  const [department, setDepartment] = useState(BHU_DEPARTMENTS[0]);
  const [courseYear, setCourseYear] = useState(COURSE_YEARS[0]);
  const [teamName, setTeamName] = useState('');
  const [teamMembers, setTeamMembers] = useState<string[]>([]);
  const [verificationCode, setVerificationCode] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetSignal, setTurnstileResetSignal] = useState(0);
  const [otpSending, setOtpSending] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpStatus, setOtpStatus] = useState<string | null>(null);
  const [otpSentForEmail, setOtpSentForEmail] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<RegistrationReceipt | null>(null);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setOtpCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpCooldown]);

  useEffect(() => {
    if (!event) return;
    if (event.participationType === 'Group') {
      const initialCount = Math.max(1, event.minTeamSize - 1);
      setTeamMembers(Array.from({ length: initialCount }, () => ''));
    } else {
      setTeamMembers([]);
    }
    setTeamName('');
    setVerificationCode('');
    setOtpStatus(null);
    setOtpSentForEmail(null);
    setOtpCooldown(0);
    setError(null);
    setReceipt(null);
  }, [slug, event?.participationType, event?.minTeamSize]);

  if (!event) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
        <h1 className="font-display text-3xl font-bold text-white">Event Not Found</h1>
        <p className="text-sm text-slate-400">
          The requested event registration page does not exist. Please pick an event from our catalog.
        </p>
        <Link
          to="/events"
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-950 bg-amber-400 rounded-xl hover:bg-amber-300"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to All Events
        </Link>
      </div>
    );
  }

  const isOpen = event.registrationOpen !== false;
  const isGroup = event.participationType === 'Group';
  const maxAdditionalMembers = Math.max(0, event.maxTeamSize - 1);
  const minAdditionalMembers = Math.max(0, event.minTeamSize - 1);

  const addTeammate = () => {
    if (teamMembers.length < maxAdditionalMembers) {
      setTeamMembers((prev) => [...prev, '']);
    }
  };

  const updateTeammate = (idx: number, val: string) => {
    setTeamMembers((prev) => prev.map((m, i) => (i === idx ? val : m)));
  };

  const removeTeammate = (idx: number) => {
    if (teamMembers.length > minAdditionalMembers) {
      setTeamMembers((prev) => prev.filter((_, i) => i !== idx));
    }
  };

  const handleSendOtp = async () => {
    setError(null);
    setOtpStatus(null);
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@bhu\.ac\.in$/i.test(normalizedEmail)) {
      setError('Please enter your official @bhu.ac.in email address before requesting a code.');
      return;
    }
    if (!turnstileToken) {
      setError('Please complete the verification check below before requesting your email code.');
      return;
    }

    setOtpSending(true);
    try {
      const res = await fetch('/api/registrations/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventSlug: event.slug,
          email: normalizedEmail,
          turnstileToken,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        cooldownSeconds?: number;
        error?: string;
      };
      setTurnstileToken('');
      setTurnstileResetSignal((k) => k + 1);
      if (!res.ok) {
        setError(data.error || 'Could not send verification code. Please try again.');
        return;
      }
      setOtpSentForEmail(normalizedEmail);
      setOtpCooldown(data.cooldownSeconds ?? 45);
      setOtpStatus(
        data.message || `6-digit verification code sent to ${normalizedEmail} (expires in 10 minutes).`
      );
    } catch {
      setTurnstileToken('');
      setTurnstileResetSignal((k) => k + 1);
      setError('Network error while sending verification code.');
    } finally {
      setOtpSending(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@bhu\.ac\.in$/i.test(normalizedEmail)) {
      setError('Please enter an official @bhu.ac.in email address.');
      return;
    }
    if (!/^[0-9]{6}$/.test(verificationCode.trim())) {
      setError('Please enter the 6-digit verification code sent to your @bhu.ac.in email.');
      return;
    }
    if (!turnstileToken) {
      setError('Please complete the human verification check before submitting.');
      return;
    }

    if (!agreed) {
      setError('Please confirm that you hold a valid BHU student ID / passbook and accept the event rules.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/registrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventSlug: event.slug,
          fullName,
          email: normalizedEmail,
          phone,
          enrollmentNo,
          department,
          courseYear,
          participationMode: event.participationType,
          teamName: isGroup ? teamName : '',
          teamMembers: isGroup ? teamMembers.map((m) => m.trim()).filter(Boolean) : [],
          verificationCode: verificationCode.trim(),
          turnstileToken,
        }),
      });
      const data = (await res.json()) as { registration?: RegistrationReceipt; error?: string };
      setTurnstileToken('');
      setTurnstileResetSignal((k) => k + 1);
      if (!res.ok || !data.registration) {
        setError(data.error || 'Could not complete registration. Please check your details.');
        return;
      }
      setReceipt(data.registration);
    } catch {
      setTurnstileToken('');
      setTurnstileResetSignal((k) => k + 1);
      setError('Network error while saving registration. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm bg-black/40 border border-white/15 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Top Breadcrumb + Quick Event Switcher */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 mb-8 border-b border-white/10">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Link to="/events" className="inline-flex items-center gap-1 hover:text-amber-300 font-medium">
            <ArrowLeft className="w-3.5 h-3.5" />
            All Events
          </Link>
          <span aria-hidden="true">/</span>
          <span>{event.category}</span>
          <span aria-hidden="true">/</span>
          <span className="text-white font-medium truncate max-w-[220px]">{event.title}</span>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="event-switcher" className="text-xs text-slate-400 whitespace-nowrap">
            Switch Event:
          </label>
          <select
            id="event-switcher"
            value={event.slug}
            onChange={(e) => navigate(`/register/${e.target.value}`)}
            className="text-xs font-medium bg-[#0D0E1B] border border-white/15 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-amber-400 max-w-[280px]"
          >
            {events.map((ev) => (
              <option key={ev.slug} value={ev.slug}>
                {ev.category} — {ev.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left Column: Event Details & Rules */}
        <aside className="no-print lg:col-span-5 space-y-6">
          <div className="border border-white/10 rounded-2xl bg-[#0D0E1B] overflow-hidden">
            <div className="relative aspect-[16/10] w-full bg-[#131426]">
              <SafeImage
                src={event.image}
                alt={event.title}
                className="w-full h-full object-cover"
                fallbackLabel={event.title}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0D0E1B] via-transparent to-transparent" />
            </div>
            <div className="p-6 space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span className="font-mono text-violet-300">{event.code}</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-amber-300">{event.category}</span>
                <span aria-hidden="true">·</span>
                <span>{event.participationType} Event</span>
              </div>

              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {event.title}
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed">{event.shortDescription}</p>

              <div className="pt-4 border-t border-white/10 space-y-2.5 text-xs text-slate-300">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>
                    {event.scheduleDate} · {event.phase}
                  </span>
                </div>
                {event.allottedMinutes !== null && (
                  <div className="flex items-center gap-2 tabular-nums">
                    <Clock className="w-4 h-4 text-fuchsia-400 shrink-0" />
                    <span>Allotted Time: {event.allottedMinutes} minutes max</span>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-violet-400 shrink-0" />
                  <span>{event.venue}</span>
                </div>
                <div className="flex items-center gap-2 tabular-nums">
                  <Users className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    {event.minTeamSize === event.maxTeamSize
                      ? `${event.minTeamSize} participant${event.minTeamSize > 1 ? 's' : ''}`
                      : `${event.minTeamSize}–${event.maxTeamSize} participants`}
                    {event.maxAccompanists > 0 ? ` (+ up to ${event.maxAccompanists} accompanists)` : ''}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="stage-glass border border-white/10 rounded-2xl p-6 space-y-3">
            <h2 className="font-display text-base font-bold text-white">
              Guiding Rules & Evaluation
            </h2>
            <ol className="space-y-2.5 text-sm text-slate-300 list-decimal list-inside">
              {event.rules.map((rule, idx) => (
                <li key={idx} className="leading-relaxed">
                  {rule}
                </li>
              ))}
            </ol>
          </div>
        </aside>

        {/* Right Column: Registration Form OR Confirmation Receipt */}
        <section className="lg:col-span-7 space-y-6">
          {receipt ? (
            <div className="print-pass stage-glass border border-white/15 rounded-2xl p-6 sm:p-8 space-y-6">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-7 h-7 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-emerald-300 uppercase tracking-wider">
                    Registration Confirmed
                  </p>
                  <h2 className="font-display text-2xl font-bold text-white mt-0.5">
                    You are registered for {receipt.eventTitle}
                  </h2>
                  <p className="text-sm text-slate-300 mt-1">
                    Your entry has been saved for AAKANKSHA 2027. Bring your valid BHU Student ID / passbook 30 minutes prior to your round.
                  </p>
                </div>
              </div>

              <div className="p-5 rounded-xl bg-black/35 border border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-xs text-slate-400">Registration Code</p>
                  <p className="font-mono text-base font-semibold text-amber-300 tabular-nums mt-0.5">
                    {receipt.registrationCode}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">BHU Enrollment No.</p>
                  <p className="font-mono text-sm font-medium text-white mt-0.5">
                    {receipt.enrollmentNo}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Participant / Lead</p>
                  <p className="font-medium text-white mt-0.5">{receipt.fullName}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Department & Course</p>
                  <p className="text-slate-200 mt-0.5">
                    {receipt.department} · {receipt.courseYear}
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-xs text-slate-400">Schedule & Venue</p>
                  <p className="text-slate-200 mt-0.5">
                    {receipt.scheduleDate} · {receipt.venue}
                  </p>
                </div>
                {receipt.participationMode === 'Group' && (
                  <div className="sm:col-span-2 pt-2 border-t border-white/10">
                    <p className="text-xs text-slate-400">Team Details ({receipt.teamName})</p>
                    <p className="text-slate-200 mt-0.5">
                      {[receipt.fullName, ...receipt.teamMembers].join(', ')}
                    </p>
                  </div>
                )}
              </div>

              <div className="no-print flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-950 bg-amber-400 rounded-xl hover:bg-amber-300 transition-colors"
                >
                  <Printer className="w-4 h-4" />
                  Print Confirmation
                </button>
                <Link
                  to="/events"
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-violet-600 rounded-xl hover:bg-violet-500 transition-colors"
                >
                  Register for Another Event
                </Link>
              </div>
            </div>
          ) : !isOpen ? (
            <div className="stage-glass border border-rose-400/30 rounded-2xl p-8 text-center space-y-4">
              <Lock className="w-10 h-10 text-rose-400 mx-auto" />
              <h2 className="font-display text-2xl font-bold text-white">
                Registrations Currently Closed
              </h2>
              <p className="text-sm text-slate-300 max-w-md mx-auto leading-relaxed">
                Online registrations for <strong className="text-white">{event.title}</strong> are currently closed and will open when enabled by the organizing committee. Review the official rules on the left meanwhile.
              </p>
              <Link
                to="/events"
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-slate-950 bg-amber-400 rounded-xl hover:bg-amber-300"
              >
                Back to All Events
              </Link>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="stage-glass border border-white/10 rounded-2xl p-6 sm:p-8 space-y-6"
            >
              <div className="space-y-1 border-b border-white/10 pb-4">
                <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                  Participant Registration Form
                </h2>
                <p className="text-xs text-slate-400">
                  Registering for <span className="font-semibold text-amber-300">{event.title}</span> ({event.category} · {event.participationType})
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-400/30 text-sm text-rose-200"
                >
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="reg-fullname" className="block text-xs font-semibold text-slate-300">
                    {isGroup ? 'Group Leader Full Name *' : 'Full Name *'}
                  </label>
                  <input
                    id="reg-fullname"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Ananya Mishra"
                    className={inputClass}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-300">
                    BHU Email Address (@bhu.ac.in) *
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    required
                    maxLength={120}
                    pattern="[^@\s]+@bhu\.ac\.in"
                    title="Please enter your official @bhu.ac.in email address"
                    value={email}
                    onChange={(e) => {
                      const next = e.target.value;
                      setEmail(next);
                      if (otpSentForEmail && next.trim().toLowerCase() !== otpSentForEmail) {
                        setOtpSentForEmail(null);
                        setOtpStatus(null);
                      }
                    }}
                    placeholder="student@bhu.ac.in"
                    className={inputClass}
                  />
                  <p className="text-[11px] text-slate-400">Only @bhu.ac.in email addresses are accepted.</p>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reg-phone" className="block text-xs font-semibold text-slate-300">
                    Mobile Number (WhatsApp) *
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g., 9876543210"
                    className={`${inputClass} tabular-nums`}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reg-enrollment" className="block text-xs font-semibold text-slate-300">
                    BHU Enrollment / Roll Number *
                  </label>
                  <input
                    id="reg-enrollment"
                    type="text"
                    required
                    minLength={3}
                    maxLength={40}
                    value={enrollmentNo}
                    onChange={(e) => setEnrollmentNo(e.target.value)}
                    placeholder="e.g., 2425ISC042"
                    className={`${inputClass} font-mono uppercase`}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reg-dept" className="block text-xs font-semibold text-slate-300">
                    Department / Institute *
                  </label>
                  <select
                    id="reg-dept"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#0D0E1B] border border-white/15 rounded-xl text-white focus:outline-none focus:border-amber-400"
                  >
                    {BHU_DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reg-course" className="block text-xs font-semibold text-slate-300">
                    Course & Year *
                  </label>
                  <select
                    id="reg-course"
                    value={courseYear}
                    onChange={(e) => setCourseYear(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#0D0E1B] border border-white/15 rounded-xl text-white focus:outline-none focus:border-amber-400"
                  >
                    {COURSE_YEARS.map((cy) => (
                      <option key={cy} value={cy}>
                        {cy}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {isGroup && (
                <div className="p-4 rounded-xl bg-black/30 border border-white/10 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-white">
                        Group Roster (
                        {event.minTeamSize === event.maxTeamSize
                          ? `Exactly ${event.minTeamSize} participants`
                          : `${event.minTeamSize}–${event.maxTeamSize} participants total`}
                        )
                      </p>
                      <p className="text-xs text-slate-400">
                        Each member must carry their individual BHU I-card / passbook.
                      </p>
                    </div>
                    {teamMembers.length < maxAdditionalMembers && (
                      <button
                        type="button"
                        onClick={addTeammate}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded-lg hover:bg-amber-400/20 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Member
                      </button>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="reg-team-name" className="block text-xs font-semibold text-slate-300">
                      Team Name *
                    </label>
                    <input
                      id="reg-team-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={teamName}
                      onChange={(e) => setTeamName(e.target.value)}
                      placeholder="e.g., Kashi Rhythms"
                      className={inputClass}
                    />
                  </div>

                  <div className="space-y-2.5">
                    {teamMembers.map((member, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          required={idx < minAdditionalMembers}
                          maxLength={80}
                          value={member}
                          onChange={(e) => updateTeammate(idx, e.target.value)}
                          placeholder={`Member ${idx + 2} Full Name${idx < minAdditionalMembers ? ' *' : ''}`}
                          className={`flex-1 ${inputClass}`}
                        />
                        {teamMembers.length > minAdditionalMembers && (
                          <button
                            type="button"
                            onClick={() => removeTeammate(idx)}
                            aria-label={`Remove member ${idx + 2}`}
                            className="p-2.5 text-slate-400 hover:text-rose-400 rounded-xl border border-white/15 bg-black/40"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="p-4 sm:p-5 rounded-xl bg-black/30 border border-white/10 space-y-4">
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-white">
                    Step 2 · Human Check & @bhu.ac.in Email Verification *
                  </h3>
                  <p className="text-xs text-slate-400">
                    Complete the security check, request a 6-digit one-time code to your @bhu.ac.in inbox, then enter it before final submission.
                  </p>
                </div>

                <TurnstileWidget
                  onTokenChange={setTurnstileToken}
                  resetSignal={turnstileResetSignal}
                />

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-5">
                    <button
                      type="button"
                      onClick={handleSendOtp}
                      disabled={otpSending || otpCooldown > 0 || !turnstileToken}
                      className="w-full px-4 py-2.5 text-xs sm:text-sm font-semibold text-amber-200 bg-amber-400/15 border border-amber-400/35 rounded-xl hover:bg-amber-400/25 disabled:opacity-50 transition-colors"
                    >
                      {otpSending
                        ? 'Sending Code...'
                        : otpCooldown > 0
                        ? `Resend Code (${otpCooldown}s)`
                        : otpSentForEmail
                        ? 'Resend 6-Digit Code'
                        : 'Send Verification Code'}
                    </button>
                  </div>

                  <div className="sm:col-span-7 space-y-1.5">
                    <label htmlFor="reg-otp" className="block text-xs font-semibold text-slate-300">
                      6-Digit Email Verification Code *
                    </label>
                    <input
                      id="reg-otp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      required
                      maxLength={6}
                      pattern="[0-9]{6}"
                      value={verificationCode}
                      onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter 6-digit code"
                      className={`${inputClass} font-mono tracking-[0.25em]`}
                    />
                  </div>
                </div>

                {otpStatus && (
                  <p className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-400/30 rounded-lg px-3 py-2">
                    {otpStatus} Notice: the security check above resets automatically after sending so you can confirm once more before submitting.
                  </p>
                )}
              </div>

              <label className="flex items-start gap-3 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-white/25 bg-black/40 text-amber-400 focus:ring-amber-400"
                />
                <span>
                  I confirm that the details provided are accurate, I hold a valid Banaras Hindu University student ID card / passbook, I agree to report 30 minutes before the event at {event.venue}, and I accept the{' '}
                  <Link to="/privacy-policy" className="text-amber-300 underline">
                    Privacy Policy
                  </Link>{' '}
                  and{' '}
                  <Link to="/terms" className="text-amber-300 underline">
                    Terms of Use
                  </Link>
                  .
                </span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto px-7 py-3.5 text-sm font-semibold text-slate-950 bg-gradient-to-r from-amber-400 via-amber-300 to-yellow-300 rounded-xl hover:brightness-105 disabled:opacity-60 transition-all shadow-lg shadow-amber-500/20"
              >
                {submitting ? 'Submitting Registration...' : `Complete Registration for ${event.title}`}
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
