import '@/ui/ui.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { acquireSaveLock } from './persistence/save-lock';
import { AlreadyOpen } from './ui/panels/AlreadyOpen';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Missing #root element');
}

void acquireSaveLock().then((owned) => {
  createRoot(rootEl).render(<StrictMode>{owned ? <App /> : <AlreadyOpen />}</StrictMode>);
});

// Installed or in a browser tab, the deployed game keeps itself for offline play (vite-plugins/pwa.ts).
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
  void navigator.serviceWorker.register('./sw.js').catch(() => undefined);
}
