import { useState, type FormEvent } from 'react';
import { CheckCircle2, Mail, MapPin, Pencil, Phone } from 'lucide-react';
import { parseHelplineContacts, useSiteSettings } from '../hooks/useSiteSettings';
import { TurnstileWidget } from '../components/TurnstileWidget';
import { useOrganizerAuth } from '../context/OrganizerAuthContext';
import { SiteSettingsEditModal } from '../components/InlineEditModals';

export function ContactPage() {
  const { settings } = useSiteSettings();
  const { editMode } = useOrganizerAuth();
  const [editingSettings, setEditingSettings] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetSignal, setTurnstileResetSignal] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!turnstileToken) {
      setError('Please complete the verification check before sending your message.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, subject, message, turnstileToken }),
      });
      const data = (await res.json()) as { error?: string };
      setTurnstileToken('');
      setTurnstileResetSignal((k) => k + 1);
      if (!res.ok) {
        setError(data.error || 'Could not send message.');
        return;
      }
      setSent(true);
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch {
      setTurnstileToken('');
      setTurnstileResetSignal((k) => k + 1);
      setError('Network error while sending message.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm bg-black/40 border border-white/15 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-3 max-w-2xl">
          <p className="text-xs font-semibold text-amber-400 uppercase tracking-wider">
            Helpdesk & Venue
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
            Contact AAKANKSHA 2027
          </h1>
          <p className="text-sm sm:text-base text-slate-300">
            Questions about event rules, team substitutions, or reporting venues? Reach out directly to our student secretariat.
          </p>
        </div>
        {editMode && (
          <button
            type="button"
            onClick={() => setEditingSettings(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-fuchsia-200 bg-fuchsia-500/20 border border-fuchsia-400/35 rounded-xl hover:bg-fuchsia-500/30 shrink-0 self-start sm:self-auto"
          >
            <Pencil className="w-3.5 h-3.5" /> Edit Email & Helpline
          </button>
        )}
      </div>

      <div className={`grid grid-cols-1 ${settings.contactPhones ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-6`}>
        <div className="stage-glass p-6 border border-white/10 rounded-2xl space-y-2">
          <MapPin className="w-5 h-5 text-amber-400" />
          <h2 className="font-display text-base font-bold text-white">Venue</h2>
          <p className="text-sm text-slate-300">
            Institute of Science, Banaras Hindu University, Varanasi – 221005
          </p>
        </div>
        <div className="stage-glass p-6 border border-white/10 rounded-2xl space-y-2">
          <Mail className="w-5 h-5 text-violet-400" />
          <h2 className="font-display text-base font-bold text-white">Email</h2>
          <p className="text-sm text-slate-300">{settings.contactEmail}</p>
        </div>
        {settings.contactPhones && (
          <div className="stage-glass p-6 border border-white/10 rounded-2xl space-y-2.5">
            <Phone className="w-5 h-5 text-fuchsia-400" />
            <h2 className="font-display text-base font-bold text-white">Helpdesk</h2>
            <ul className="space-y-1.5 text-sm text-slate-300 tabular-nums">
              {parseHelplineContacts(settings.contactPhones).map((item) => (
                <li key={item.label}>
                  {item.telHref ? (
                    <a
                      href={item.telHref}
                      className="hover:text-amber-300 transition-colors"
                    >
                      {item.label}
                    </a>
                  ) : (
                    item.label
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-5 space-y-6">
          <div className="stage-glass rounded-2xl border border-white/10 p-6 sm:p-8 space-y-5">
            <div className="space-y-2">
              <h2 className="font-display text-xl font-bold text-white">
                Primary Festival Venues
              </h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                Competitions take place across the Institute of Science campus and adjacent BHU central halls.
              </p>
            </div>
            <ul className="space-y-3 text-sm text-slate-200 divide-y divide-white/10">
              <li className="pt-2">
                <strong className="block text-amber-300">Swatantrata Bhawan Auditorium</strong>
                <span className="text-xs text-slate-400">
                  Music, Dance, Drama & Face of the Fest Finale
                </span>
              </li>
              <li className="pt-3">
                <strong className="block text-violet-300">Institute of Science Seminar Hall</strong>
                <span className="text-xs text-slate-400">
                  Debate, Poetry, Turncoat & Instrumental Solo
                </span>
              </li>
              <li className="pt-3">
                <strong className="block text-fuchsia-300">
                  New Lecture Theatre Complex & Lawns
                </strong>
                <span className="text-xs text-slate-400">
                  Essay, Quiz, Painting, Rangoli, Treasure Hunt & Slow Cycling
                </span>
              </li>
            </ul>
          </div>

          <div className="h-56 rounded-2xl overflow-hidden border border-white/10 bg-[#0D0E1B]">
            <iframe
              title="Institute of Science BHU Location Map"
              src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d14432.421333080558!2d82.98433759526696!3d25.267041847567732!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x398e31877e2add23%3A0x7ddc4f7fcb9a1055!2sFACULTY%20OF%20SCIENCE%20Banaras%20Hindu%20University!5e0!3m2!1sen!2sin!4v1735031656075!5m2!1sen!2sin"
              className="w-full h-full border-0 grayscale contrast-125 opacity-90"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
        </div>

        <div className="lg:col-span-7 stage-glass rounded-2xl border border-white/10 p-6 sm:p-8">
          {sent ? (
            <div className="py-12 text-center space-y-3">
              <CheckCircle2 className="w-9 h-9 text-emerald-400 mx-auto" />
              <h2 className="font-display text-2xl font-bold text-white">Message Received</h2>
              <p className="text-sm text-slate-300">
                Your inquiry has been saved to the organizer inbox. Our coordinators will reply shortly.
              </p>
              <button
                type="button"
                onClick={() => setSent(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-400 rounded-xl hover:bg-amber-300"
              >
                Send Another Inquiry
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <h2 className="font-display text-2xl font-bold text-white">Send a Message</h2>
              {error && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/30 text-sm text-rose-200">
                  {error}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your Name"
                  className={inputClass}
                />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Your Email"
                  className={inputClass}
                />
              </div>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject (e.g., Solo Dance Track Submission)"
                className={inputClass}
              />
              <textarea
                rows={5}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write your question..."
                className={inputClass}
              />
              <TurnstileWidget
                onTokenChange={setTurnstileToken}
                resetSignal={turnstileResetSignal}
              />
              <button
                type="submit"
                disabled={submitting || !turnstileToken}
                className="px-6 py-3 text-sm font-semibold text-slate-950 bg-gradient-to-r from-amber-400 to-yellow-300 rounded-xl hover:brightness-105 disabled:opacity-60 transition-all"
              >
                {submitting ? 'Sending...' : 'Send Message'}
              </button>
            </form>
          )}
        </div>
      </div>

      {editingSettings && (
        <SiteSettingsEditModal settings={settings} onClose={() => setEditingSettings(false)} />
      )}
    </div>
  );
}
