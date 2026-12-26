import { Link } from 'react-router-dom';
import { AlertTriangle, FileCheck2, Scale } from 'lucide-react';
import { useSiteSettings } from '../hooks/useSiteSettings';

export function TermsPage() {
  const { settings } = useSiteSettings();

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="space-y-3 border-b border-white/10 pb-8">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/30 text-amber-200 text-xs font-semibold">
          <Scale className="w-3.5 h-3.5 text-amber-300" />
          Effective Version 2027-01
        </div>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
          Terms of Use
        </h1>
        <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
          By accessing this website or submitting a registration for <strong>AAKANKSHA 2027</strong> (Institute of Science, Banaras Hindu University), you agree to abide by these Terms of Use and the official competition guidelines published by the Organizing Committee.
        </p>
      </div>

      <div className="space-y-8 text-sm text-slate-300 leading-relaxed">
        <section className="stage-glass rounded-2xl border border-white/10 p-6 space-y-3">
          <h2 className="font-display text-xl font-bold text-white">1. Eligibility & Registration Integrity</h2>
          <ul className="list-disc list-inside space-y-1.5">
            <li>Participation is open exclusively to bona fide students of Banaras Hindu University / Institute of Science meeting event-specific criteria.</li>
            <li>Registrants must apply using a valid <code className="text-amber-300">@bhu.ac.in</code> institutional email address and accurate BHU Enrollment / Roll Number.</li>
            <li>Each student/team may submit only <strong>one entry per competition</strong>. Providing forged details, proxy participants, or mismatched IDs results in automatic disqualification.</li>
            <li>Every participant (and every member in a Group event) must carry a physical valid BHU Student ID card or fee passbook and report at least <strong>30 minutes prior</strong> to their scheduled round.</li>
          </ul>
        </section>

        <section className="stage-glass rounded-2xl border border-white/10 p-6 space-y-3">
          <h2 className="font-display text-xl font-bold text-white">2. Event Schedules, Registration Windows & Jury Authority</h2>
          <ul className="list-disc list-inside space-y-1.5">
            <li>Registration forms open and close individually at the discretion of the Organizing Committee (<Link to="/events" className="text-amber-300 underline">check live event status</Link>). Submission after closing or for closed events is prohibited.</li>
            <li>Festival dates, round venues, and allotted time slots are subject to official university approvals and updates published on the Notice Board.</li>
            <li>Strict adherence to participant counts, time limits, and accompaniment caps specified in each competition’s rulebook is mandatory.</li>
            <li>Decisions of the Judges, Faculty Advisors, and the Dean / Director regarding scoring, rule interpretation, and prize awards are final and binding.</li>
          </ul>
        </section>

        <section className="stage-glass rounded-2xl border border-rose-400/25 bg-rose-500/[0.04] p-6 space-y-3">
          <h2 className="font-display text-xl font-bold text-white inline-flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-400" />
            3. Campus Code of Conduct & Prohibited Items
          </h2>
          <ul className="list-disc list-inside space-y-1.5">
            <li>Explosives, open fire, flammable substances, sharp props, harmful chemicals, intoxicants, or hazardous stage materials are <strong>strictly prohibited</strong> on campus stages and auditoriums.</li>
            <li>Vulgarity, hate speech, defamation, damage to university property, or misconduct toward volunteers, judges, or fellow students results in immediate disqualification and disciplinary referral under BHU statutes.</li>
            <li>Use of unauthorized mobile devices, AI tools, or external unfair means during Literary, Quiz, or Fine Arts competitions will lead to immediate expulsion from the event.</li>
          </ul>
        </section>

        <section className="stage-glass rounded-2xl border border-white/10 p-6 space-y-3">
          <h2 className="font-display text-xl font-bold text-white">4. Original Content & Website Acceptable Use</h2>
          <ul className="list-disc list-inside space-y-1.5">
            <li>Entries submitted for Poetry, Essay, Short Story, Photography, Painting, Sketching, Poster Making, and Cartooning must be original student work created in compliance with event rules.</li>
            <li>Users must not attempt to bypass registration gates, perform automated scraping, brute-force organizer endpoints, inject malicious payloads, or interfere with portal availability.</li>
            <li>The AAKANKSHA portal relies on your acceptance of our <Link to="/privacy-policy" className="text-amber-300 underline">Privacy Policy</Link> and <Link to="/cookies-policy" className="text-amber-300 underline">Cookies & Caching Policy</Link>.</li>
          </ul>
        </section>

        <section className="stage-glass rounded-2xl border border-white/10 p-6 space-y-3">
          <h2 className="font-display text-xl font-bold text-white">5. Limitation & Updates to Terms</h2>
          <p>
            While we maintain redundant cloud infrastructure and real-time synchronization, the Organizing Committee is not liable for temporary ISP outages or device-level browser misconfigurations preventing timely form submission. For rule clarifications or urgent support, contact <strong className="text-white">{settings.contactEmail}</strong> ({settings.contactPhones}).
          </p>
          <p className="text-xs text-slate-400 inline-flex items-center gap-1.5 pt-1">
            <FileCheck2 className="w-4 h-4 text-emerald-400" />
            Official Brochure & Competition Guidelines apply alongside these Terms of Use.
          </p>
        </section>
      </div>
    </div>
  );
}
