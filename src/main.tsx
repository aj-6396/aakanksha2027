import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { initSilentPwaUpdater } from './lib/pwaAutoUpdate.ts';

initSilentPwaUpdater(registerSW);

createRoot(document.getElementById('root')!).render(<App />);
