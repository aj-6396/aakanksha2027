import { Link } from 'react-router-dom';
import { Lock, Mail, ShieldCheck } from 'lucide-react';
import { useSiteSettings } from '../hooks/useSiteSettings';

export function PrivacyPolicyPage() {
  const { settings } = useSiteSettings();

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="space-y-3 border-b border-white/10 pb-8">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-500/15 border border-violet-400/30 text-violet-200 text-xs font-semibold">
          <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
          Effective Version 2027-01
        </div>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
          Privacy Policy
        </h1>
        <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
          This Privacy Policy explains how the Organizing Committee of <strong>AAKANKSHA 2027</strong> (Annual Youth Festival of the Institute of Science, Banaras Hindu University, Varanasi) collects, stores, uses, and safeguards student and visitor information submitted through this portal.
        </p>
      </div>

      <div className="space-y-8 text-sm text-slate-300 leading-relaxed">
        <section className="stage-glass rounded-2xl border border-white/10 p-6 space-y-3">
          <h2 className="font-display text-xl font-bold text-white">1. Information We Collect</h2>
          <p>When you participate in AAKANKSHA 2027 or contact our organizing team, we may collect:</p>
          <ul className="list-disc list-inside space-y-1.5 text-slate-300">
            <li>
              <strong className="text-white">Participant Registration Data:</strong> Full name, official <code className="text-amber-300">@bhu.ac.in</code> email address, mobile contact number, BHU Enrollment / Roll Number, department/institute affiliation, course & academic year, and for Group events, your team name and teammate full names.
            </li>
            <li>
              <strong className="text-white">Event Participation Records:</strong> Unique registration confirmation codes (<code className="text-amber-300">AAK27-*</code>), venue attendance status (<code className="text-amber-300">Pending / Present / Absent</code>), and internal round scores entered by authorized organizers.
            </li>
            <li>
              <strong className="text-white">Contact Helpdesk Inquiries:</strong> Name, email address, subject, and message submitted through the <Link to="/contact" className="text-amber-300 underline">Contact Page</Link>.
            </li>
            <li>
              <strong className="text-white">Verification & Security Telemetry:</strong> One-time 6-digit <code className="text-amber-300">@bhu.ac.in</code> verification code hashes (valid for 10 minutes), Cloudflare Turnstile anti-bot tokens, privacy/cookie preference state (<code className="text-amber-300">aakanksha_consent_v1</code>), and IP/email rate-limit counters.
            </li>
          </ul>
        </section>

        <section className="stage-glass rounded-2xl border border-white/10 p-6 space-y-3">
          <h2 className="font-display text-xl font-bold text-white">2. How We Use Your Information</h2>
          <ul className="list-disc list-inside space-y-1.5">
            <li>Verifying student eligibility under Banaras Hindu University / Institute of Science rules (via official <code className="text-amber-300">@bhu.ac.in</code> domain verification and BHU Enrollment ID checks).</li>
            <li>Generating individual and group registration confirmations, managing audition slots, coordinating reporting at New Lecture Theatre Complex and Swatantrata Bhawan, and verifying identity at check-in.</li>
            <li>Publishing schedule notices, responding to helpdesk queries, and issuing festival certificates or prizes to shortlisted/winning participants.</li>
            <li>Maintaining platform security, preventing duplicate entries per event, and auditing organizer actions.</li>
          </ul>
        </section>

        <section className="stage-glass rounded-2xl border border-white/10 p-6 space-y-3">
          <h2 className="font-display text-xl font-bold text-white">3. Data Storage, Security & Access Controls</h2>
          <p>
            Registration, schedule, announcement, and contact records are stored in a secured <strong>Supabase PostgreSQL</strong> database protected by Row Level Security (RLS) policies:
          </p>
          <ul className="list-disc list-inside space-y-1.5">
            <li>Private tables (<code className="text-amber-300">registrations</code>, <code className="text-amber-300">contact_messages</code>, <code className="text-amber-300">email_verifications</code>, <code className="text-amber-300">organizers</code>, <code className="text-amber-300">audit_logs</code>, and <code className="text-amber-300">rate_limits</code>) block public anonymous reads and writes.</li>
            <li>Coordinator phone numbers in <code className="text-amber-300">team_members</code> remain hidden from public pages and APIs by default unless explicitly marked public (<code className="text-amber-300">show_phone</code>).</li>
            <li>Only authenticated Festival Admins and Superadmins (signed in via individual Supabase Auth accounts) can view participant rosters, mark attendance, record scores, or export event CSV sheets. All organizer changes and exports are logged for Superadmin audit review.</li>
            <li>Public API endpoints do not expose personal student registration details, live participant lists, or internal judge scores without official organizer clearance.</li>
            <li>We do <strong>not</strong> sell, rent, or monetize student data to advertisers or external commercial data brokers.</li>
          </ul>
        </section>

        <section className="stage-glass rounded-2xl border border-white/10 p-6 space-y-3">
          <h2 className="font-display text-xl font-bold text-white">4. Event Photography, Stage Media & Publicity</h2>
          <p>
            AAKANKSHA is an official university cultural festival. Performances, exhibitions, prize distributions, and audience moments at campus venues may be photographed or recorded by the Media & Photography team for display in the festival <Link to="/gallery" className="text-amber-300 underline">Photo Archive</Link>, official BHU newsletters, and festival social channels. If you wish to request removal of a specific personal photograph, contact the Secretariat.
          </p>
        </section>

        <section className="stage-glass rounded-2xl border border-white/10 p-6 space-y-3">
          <h2 className="font-display text-xl font-bold text-white">5. Retention & Student Rights</h2>
          <p>
            Registration and award records are retained for the active AAKANKSHA 2027 festival cycle, post-fest certification verification, and Institute of Science archival reporting. Students may request correction of inaccurate enrollment/name details or withdrawal of a registration prior to auditions by writing to us or visiting the coordinator desk.
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-4 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Mail className="w-4 h-4 text-amber-300" />
              {settings.contactEmail}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-violet-400" />
              Also see:{' '}
              <Link to="/terms" className="text-amber-300 underline">
                Terms of Use
              </Link>{' '}
              ·{' '}
              <Link to="/cookies-policy" className="text-amber-300 underline">
                Cookies & Caching Policy
              </Link>
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
