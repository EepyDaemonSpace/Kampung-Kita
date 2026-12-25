/**
 * Keeps casual players out of the browser's developer tools. It only deters: the browser's own menu still opens them,
 * and what protects progress is the server's town (ADR-0006).
 */
type Keys = Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>;

/** F12, Ctrl+Shift+I/J/C (Cmd+Option on a Mac) and view source. `code`, since Option changes the letter typed. */
export function isDevShortcut(e: Keys): boolean {
  if (e.code === 'F12') return true;
  if (!e.ctrlKey && !e.metaKey) return false;
  if (e.code === 'KeyU') return !e.shiftKey;
  return (e.shiftKey || e.altKey) && ['KeyI', 'KeyJ', 'KeyC'].includes(e.code);
}

export function blockInspect(target: Window = window): void {
  // long press on a phone raises this too
  target.addEventListener('contextmenu', (e) => e.preventDefault());
  target.addEventListener('keydown', (e) => isDevShortcut(e) && e.preventDefault(), { capture: true });
}
