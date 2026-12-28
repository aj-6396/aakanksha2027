import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { Analytics } from '@vercel/analytics/react';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { ConsentPrompt } from './components/ConsentPrompt';
import { PushPermissionPrompt } from './components/PushPermissionPrompt';
import { OrganizerAuthProvider } from './context/OrganizerAuthContext';
import { SuperadminEditBar } from './components/SuperadminEditBar';
import { HomePage } from './pages/HomePage';
import { EventsPage } from './pages/EventsPage';
import { EventRegistrationPage } from './pages/EventRegistrationPage';
import { TeamPage } from './pages/TeamPage';
import { GalleryPage } from './pages/GalleryPage';
import { ContactPage } from './pages/ContactPage';
import { MySchedulePage } from './pages/MySchedulePage';
import { AdminPage } from './pages/AdminPage';
import { PrivacyPolicyPage } from './pages/PrivacyPolicyPage';
import { TermsPage } from './pages/TermsPage';
import { CookiesPolicyPage } from './pages/CookiesPolicyPage';

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

export default function App() {
  return (
    <OrganizerAuthProvider>
      <BrowserRouter>
        <ScrollToTop />
        <div className="min-h-screen flex flex-col stage-backdrop text-slate-100">
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/events" element={<EventsPage />} />
              <Route path="/events/:categorySlug" element={<EventsPage />} />
              <Route path="/register/:slug" element={<EventRegistrationPage />} />
              <Route path="/team" element={<TeamPage />} />
              <Route path="/gallery" element={<GalleryPage />} />
              <Route path="/my-schedule" element={<MySchedulePage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="/cookies-policy" element={<CookiesPolicyPage />} />
              <Route path="/admin" element={<AdminPage initialRole="admin" />} />
              <Route path="/superadmin" element={<AdminPage initialRole="superadmin" />} />
              <Route path="*" element={<HomePage />} />
            </Routes>
          </main>
          <Footer />
          <ConsentPrompt />
          <PushPermissionPrompt />
          <SuperadminEditBar />
          <Analytics />
        </div>
      </BrowserRouter>
    </OrganizerAuthProvider>
  );
}
