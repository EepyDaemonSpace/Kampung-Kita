import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ambienceNotes } from '@/game/audio/ambience';
import { SoundEngine } from '@/game/audio/soundEngine';

const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};
const fakeContext = () => {
  const made = { notes: 0, resumed: 0 };
  const param = { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} };
  const context = {
    state: 'running', currentTime: 0, destination: {},
    resume: async () => void ((context.state = 'running'), made.resumed++),
    suspend: async () => void (context.state = 'suspended'),
    createOscillator: () => (made.notes++, { frequency: param, type: 'sine', connect() {}, start() {}, stop() {} }),
    createGain: () => ({ gain: param, connect() {} }),
  };
  return { made, create: () => context as unknown as AudioContext };
};
const heard = (field: boolean, market: boolean, night: boolean) =>
  Array.from({ length: 24 }, (_, i) => ambienceNotes(i, { field, market }, night)).flat().map((n) => n.voice);

describe('ambience', () => {
  it('gives fields birds by day and crickets by night, and the market a murmur by day', () => {
    expect(new Set(heard(true, false, false))).toEqual(new Set(['bird']));
    expect(new Set(heard(true, false, true))).toEqual(new Set(['cricket']));
    expect(new Set(heard(false, true, false))).toEqual(new Set(['murmur', 'bell']));
    expect(heard(false, true, true)).toEqual([]);
    expect(heard(false, false, false)).toEqual([]);
  });
});

describe('a hidden tab', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', { setInterval, clearInterval });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('stays silent, and the effects switch silences the ambience', () => {
    const { made, create } = fakeContext();
    const engine = new SoundEngine(memory(), create);
    engine.setMusicMuted(true);
    engine.setAmbience({ field: true, market: true });
    engine.unlock();
    vi.advanceTimersByTime(12_000);
    expect(made.notes).toBeGreaterThan(0);

    engine.setMusicMuted(false);
    engine.setHidden(true);
    const before = made.notes;
    vi.advanceTimersByTime(12_000);
    expect([made.notes - before, made.resumed]).toEqual([0, 0]);

    engine.setHidden(false);
    engine.setMusicMuted(true);
    engine.setSfxMuted(true);
    const muted = made.notes;
    vi.advanceTimersByTime(12_000);
    expect(made.notes).toBe(muted);
  });
});
