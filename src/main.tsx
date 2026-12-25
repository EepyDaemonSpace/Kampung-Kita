import '@/ui/ui.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { blockInspect } from './app/noInspect';
import { hideSplash } from './app/splash';
import { acquireSaveLock } from './persistence/save-lock';
import { AlreadyOpen } from './ui/panels/AlreadyOpen';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Missing #root element');
}

// the dev server keeps its tools
if (import.meta.env.PROD) blockInspect();

// a picture that never arrives must not keep the player out
window.setTimeout(hideSplash, 8000);

// signs drawn on the canvas do not redraw when a font arrives late, so it is fetched first
const font = document.fonts.load("700 16px 'Baloo 2 Variable'").catch(() => []);
void Promise.all([acquireSaveLock(), font]).then(([owned]) => {
  if (!owned) hideSplash();
  createRoot(rootEl).render(<StrictMode>{owned ? <App /> : <AlreadyOpen />}</StrictMode>);
});

// Installed or in a browser tab, the deployed game keeps itself for offline play (vite-plugins/pwa.ts).
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
  void navigator.serviceWorker.register('./sw.js').catch(() => undefined);
}
