/** A choice made in Settings is still there after the page is loaded again. */
import { afterEach, describe, expect, it, vi } from 'vitest';

const loadStore = async () => {
  vi.resetModules();
  return (await import('@/ui/stores/useGameStore')).useGameStore;
};

describe('the chosen language', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is still chosen after a reload', async () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
    (await loadStore()).getState().toggleLocale();
    expect((await loadStore()).getState().locale).toBe('en');
  });
});
