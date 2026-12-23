/** The splash lives in index.html, so it shows before any script has arrived. */
const MIN_SHOWN_MS = 1000; // long enough not to read as a flash
const FADE_MS = 400; // matches the transition in index.html

/** Fades the splash away, once it has been up long enough. Safe to call more than once. */
export function hideSplash(): void {
  window.setTimeout(() => {
    const splash = document.getElementById('splash');
    if (!splash) return;
    splash.classList.add('done');
    window.setTimeout(() => splash.remove(), FADE_MS);
  }, Math.max(0, MIN_SHOWN_MS - performance.now()));
}
