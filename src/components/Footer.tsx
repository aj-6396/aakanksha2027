import { Link } from 'react-router-dom';
import { SafeImage } from './SafeImage';
import { parseHelplineContacts, useSiteSettings } from '../hooks/useSiteSettings';
import { openConsentPrompt } from '../lib/consent';

export function Footer() {
  const { settings } = useSiteSettings();
  return (
    <footer className="border-t border-white/10 bg-[#05050A] text-slate-300 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 p-1.5 flex items-center justify-center">
                <SafeImage
                  src="/img/logo.png"
                  alt="AAKANKSHA 2027 Logo"
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <span className="font-display text-lg font-bold tracking-tight text-white">
                  AAKANKSHA 2027
                </span>
                <p className="text-[11px] text-amber-400 font-medium">
                  Reverberating Talents Since 1995
                </p>
              </div>
            </div>
            <p className="text-sm text-slate-400 max-w-md leading-relaxed">
              The Annual Youth Festival of the Institute of Science, Banaras Hindu University — a student-led celebration of music, dance, theatre, literature, and fine arts.
            </p>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400 pt-1">
              <a
                href="https://www.bhu.ac.in/"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-amber-300 underline underline-offset-4 transition-colors"
              >
                BHU Official
              </a>
              <span aria-hidden="true">·</span>
              <a
                href="https://www.instagram.com/iscaakanksha/"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-amber-300 underline underline-offset-4 transition-colors"
              >
                Instagram
              </a>
              <span aria-hidden="true">·</span>
              <a
                href="https://youtube.com/@iscaakanksha"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-amber-300 underline underline-offset-4 transition-colors"
              >
                YouTube
              </a>
            </div>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-sm font-semibold text-white">Festival Hub</h3>
            <ul className="space-y-2 text-sm text-slate-400">
              <li>
                <Link to="/events" className="hover:text-white transition-colors">
                  All Events & Registration
                </Link>
              </li>
              <li>
                <Link to="/team" className="hover:text-white transition-colors">
                  Organizing Committee
                </Link>
              </li>
              <li>
                <Link to="/gallery" className="hover:text-white transition-colors">
                  Photo Archive
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-white transition-colors">
                  Contact & Venue
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-3">
            <h3 className="text-sm font-semibold text-white">Venue & Secretariat</h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Institute of Science, Banaras Hindu University
              <br />
              Varanasi, Uttar Pradesh 221005
            </p>
            <div className="text-sm text-slate-400 space-y-1">
              <p>Email: {settings.contactEmail}</p>
              {settings.contactPhones && (
                <div className="space-y-0.5 pt-0.5 tabular-nums">
                  <p className="text-slate-300 font-medium">Helpline:</p>
                  {parseHelplineContacts(settings.contactPhones)
                    .slice(0, 2)
                    .map((item) => (
                      <p key={item.label}>
                        {item.telHref ? (
                          <a href={item.telHref} className="hover:text-white transition-colors">
                            {item.label}
                          </a>
                        ) : (
                          item.label
                        )}
                      </p>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-white/10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs text-slate-500">
          <p>© 2027 AAKANKSHA — Institute of Science, Banaras Hindu University.</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-slate-400">
            <Link to="/privacy-policy" className="hover:text-amber-300 transition-colors">
              Privacy Policy
            </Link>
            <span aria-hidden="true">·</span>
            <Link to="/terms" className="hover:text-amber-300 transition-colors">
              Terms of Use
            </Link>
            <span aria-hidden="true">·</span>
            <Link to="/cookies-policy" className="hover:text-amber-300 transition-colors">
              Cookies & Caching
            </Link>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => openConsentPrompt()}
              className="hover:text-amber-300 underline underline-offset-4 transition-colors"
            >
              Cookie & Policy Preferences
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
