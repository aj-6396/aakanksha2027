import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, Sparkles, X } from 'lucide-react';
import { SafeImage } from './SafeImage';
import { useMySchedule } from '../lib/mySchedule';

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const { savedSlugs } = useMySchedule();

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path);
  };

  const navLinkClass = (active: boolean) =>
    `whitespace-nowrap shrink-0 text-sm font-medium transition-colors ${
      active
        ? 'text-white relative after:absolute after:-bottom-1.5 after:inset-x-0 after:h-0.5 after:rounded-full after:bg-gradient-to-r after:from-violet-400 after:to-amber-400'
        : 'text-slate-300 hover:text-white'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-[#07070D]/80 backdrop-blur-xl border-b border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 group"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500/25 to-amber-500/20 border border-white/15 p-1 flex items-center justify-center">
            <SafeImage
              src="/img/logo.png"
              alt="AAKANKSHA 2027 Logo"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="font-display text-lg font-bold tracking-tight text-white group-hover:text-amber-300 transition-colors">
              AAKANKSHA
            </span>
            <span className="font-mono text-[11px] font-semibold text-amber-400">2027</span>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-7">
          <Link to="/" className={navLinkClass(isActive('/'))}>
            Home
          </Link>
          <Link
            to="/events"
            className={navLinkClass(isActive('/events') || isActive('/register'))}
          >
            Events
          </Link>
          <Link to="/team" className={navLinkClass(isActive('/team'))}>
            Team
          </Link>
          <Link to="/gallery" className={navLinkClass(isActive('/gallery'))}>
            Gallery
          </Link>
          <Link
            to="/my-schedule"
            className={`${navLinkClass(isActive('/my-schedule'))} inline-flex items-center gap-1.5`}
          >
            My Schedule
            {savedSlugs.length > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded-full bg-amber-400 text-slate-950 leading-none">
                {savedSlugs.length}
              </span>
            )}
          </Link>
          <Link to="/contact" className={navLinkClass(isActive('/contact'))}>
            Contact
          </Link>
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <Link
            to="/events"
            className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-950 bg-gradient-to-r from-amber-400 via-amber-300 to-yellow-300 rounded-xl hover:brightness-105 transition-all shadow-lg shadow-amber-500/20 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Register Now
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/10 transition-colors"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-white/10 bg-[#0B0C16]/95 backdrop-blur-xl px-4 py-4 space-y-1.5">
          {[
            { to: '/', label: 'Home' },
            { to: '/events', label: 'Events & Registration' },
            { to: '/team', label: 'Organizing Committee' },
            { to: '/gallery', label: 'Photo Gallery' },
            {
              to: '/my-schedule',
              label:
                savedSlugs.length > 0 ? `My Schedule (${savedSlugs.length})` : 'My Schedule & Alerts',
            },
            { to: '/contact', label: 'Contact & Venue' },
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={`block px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                isActive(item.to)
                  ? 'bg-violet-500/20 text-white border border-violet-400/30'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              {item.label}
            </Link>
          ))}
          <div className="pt-2">
            <Link
              to="/events"
              onClick={() => setMobileOpen(false)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-slate-950 bg-gradient-to-r from-amber-400 to-yellow-300 rounded-xl"
            >
              <Sparkles className="w-4 h-4" />
              Register for Events
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
