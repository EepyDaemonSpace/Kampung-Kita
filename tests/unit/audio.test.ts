import { describe, expect, it } from 'vitest';
import { gamelanStep, nightStep, trackFor } from '@/game/audio/gamelan';
import { SoundEngine, soundFor } from '@/game/audio/soundEngine';

const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};

/** Counts the notes an engine would have played. */
const fakeContext = () => {
  const made = { notes: 0, suspended: 0 };
  const param = { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} };
  const context = {
    state: 'running', currentTime: 0, destination: {},
    resume: async () => {}, suspend: async () => void made.suspended++,
    createOscillator: () => (made.notes++, { frequency: param, type: 'sine', connect() {}, start() {}, stop() {} }),
    createGain: () => ({ gain: param, connect() {} }),
  };
  return { made, create: () => context as unknown as AudioContext };
};

describe('sound settings', () => {
  it('starts with music and effects on, music at 30%', () => {
    const engine = new SoundEngine(memory());
    expect([engine.isMusicMuted(), engine.getMusicVolume(), engine.isSfxMuted()]).toEqual([false, 0.3, false]);
  });

  it('remembers what the player chose', () => {
    const storage = memory();
    const first = new SoundEngine(storage);
    first.setMusicMuted(true);
    first.setMusicVolume(0.7);
    first.setSfxVolume(0);
    const next = new SoundEngine(storage);
    expect([next.isMusicMuted(), next.getMusicVolume(), next.getSfxVolume()]).toEqual([true, 0.7, 0]);
  });

  it('ignores a damaged setting instead of failing', () => {
    const storage = memory();
    storage.setItem('kk_audio', '{nonsense');
    expect(new SoundEngine(storage).isMusicMuted()).toBe(false);
  });

  it('plays nothing at volume zero', () => {
    const { made, create } = fakeContext();
    const engine = new SoundEngine(memory(), create);
    engine.unlock();
    engine.setSfxVolume(0);
    engine.setMusicVolume(0);
    engine.play('harvest');
    engine.celebrate();
    expect(made.notes).toBe(0);
    engine.setMusicVolume(0.5);
    engine.celebrate();
    expect(made.notes).toBeGreaterThan(0);
  });
});

describe('music and effects', () => {
  it('plays a day track by day and a sparser one at night', () => {
    expect([trackFor(6 * 60), trackFor(12 * 60), trackFor(18 * 60), trackFor(5 * 60 + 59)]).toEqual(['day', 'day', 'night', 'night']);
    const count = (step: (n: number) => unknown[]) => Array.from({ length: 32 }, (_, i) => step(i).length).reduce((a, b) => a + b);
    expect(count(nightStep)).toBeLessThan(count(gamelanStep) / 2);
    expect(count(nightStep)).toBeGreaterThan(0);
  });

  it('gives each silent action a sound, and a refusal its own', () => {
    expect(soundFor('HAUL_LOGS', true)).toBe('timber');
    expect(soundFor('START_LOGGING', true)).toBe('chop');
    expect(soundFor('SELL_ITEM', true)).toBe('sale');
    expect(soundFor('REMOVE_BUILDING', true)).toBe('remove');
    expect(soundFor('PLACE_BUILDING', false)).toBe('error');
    // these already sound through game events, and the clock must stay silent
    for (const quiet of ['PLACE_BUILDING', 'HARVEST_CROP', 'ADVANCE_TIME', 'HYDRATE_STATE'] as const) expect(soundFor(quiet, true)).toBeNull();
    expect(soundFor('ADVANCE_TIME', false)).toBeNull();
  });
});

describe('train sounds', () => {
  const run = (muted: boolean) => {
    const { made, create } = fakeContext();
    const context = create() as unknown as Record<string, unknown>;
    let chuffs = 0;
    const node = { connect() {}, start: () => void chuffs++, stop() {}, frequency: { setValueAtTime() {} } };
    Object.assign(context, {
      sampleRate: 100,
      createBuffer: (_: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
      createBufferSource: () => ({ ...node }),
      createBiquadFilter: () => node,
    });
    const engine = new SoundEngine(null, () => context as unknown as AudioContext);
    engine.setMusicMuted(true);
    engine.setSfxMuted(muted);
    engine.unlock();
    made.notes = 0;
    engine.trainRun(true, 4.2);
    return { whistles: made.notes, chuffs };
  };

  it('whistles and chuffs, and the effects switch silences it', () => {
    const heard = run(false);
    expect(heard.whistles).toBeGreaterThan(6);
    expect(heard.chuffs).toBeGreaterThan(8);
    expect(run(true)).toEqual({ whistles: 0, chuffs: 0 });
  });
});

describe('woodcutter sounds', () => {
  it('knocks once when several blades land together', () => {
    const { made, create } = fakeContext();
    const context = create() as unknown as Record<string, unknown>;
    const node = { connect() {}, start() {}, stop() {}, frequency: { setValueAtTime() {} } };
    Object.assign(context, {
      sampleRate: 100,
      createBuffer: (_: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
      createBufferSource: () => ({ ...node }),
      createBiquadFilter: () => node,
    });
    const engine = new SoundEngine(null, () => context as unknown as AudioContext);
    engine.setMusicMuted(true);
    engine.unlock(); // the game only makes sound after a first tap
    engine.play('chop');
    const one = made.notes;
    engine.play('chop');
    expect(one).toBeGreaterThan(0);
    expect(made.notes).toBe(one);
  });
});
