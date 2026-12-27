/**
 * A cheerful Javanese-style gamelan loop as data, synthesised at runtime (no audio files).
 * Five tones in a major tuning, as on a modern angklung (GDD §10.1).
 */
export const SCALE: readonly number[] = [261.6, 293.7, 329.6, 392.0, 440.0];

export type Voice = 'saron' | 'peking' | 'kenong' | 'gong' | 'angklung' | 'suling' | 'kendang' | 'bird' | 'cricket' | 'cicada' | 'murmur' | 'bell';

export interface Note {
  voice: Voice;
  freq: number;
  /** Pitch it slides to while it rings. */
  to?: number;
  /** Seconds the note rings. */
  dur: number;
  /** Loudness relative to the music volume. */
  gain: number;
  /** Seconds to reach full loudness; struck instruments are near instant. */
  attack?: number;
}

/** Steps between gong strokes. */
export const GONGAN_STEPS = 16;
export const STEP_SECONDS = 0.3;

/** The core melody (balungan), as scale degrees; four gong cycles before it repeats. */
const BALUNGAN = [
  0, 2, 3, 3, 4, 3, 2, 3, 0, 2, 3, 4, 3, 2, 0, 0,
  2, 3, 4, 4, 3, 4, 2, 3, 4, 3, 2, 1, 2, 1, 0, 0,
  4, 4, 3, 4, 2, 2, 3, 3, 4, 4, 3, 2, 3, 4, 3, 3,
  0, 2, 3, 4, 3, 2, 3, 4, 3, 2, 1, 2, 0, 2, 0, 0,
];

/** The hand drum's bounce over eight steps: a low "dung" and a high "tak". */
const DUNG = [0, 3, 4];
const TAK = [2, 6, 7];

export function gamelanStep(step: number): Note[] {
  const beat = step % GONGAN_STEPS;
  const freq = SCALE[BALUNGAN[step % BALUNGAN.length]];
  const notes: Note[] = [{ voice: 'saron', freq, dur: 0.6, gain: 0.33 }];
  // the small metallophone sparkles an octave up, on the off beats
  if (step % 2 === 1) notes.push({ voice: 'peking', freq: freq * 2, dur: 0.35, gain: 0.17 });
  if (DUNG.includes(step % 8)) notes.push({ voice: 'kendang', freq: 170, to: 90, dur: 0.18, gain: 0.4 });
  if (TAK.includes(step % 8)) notes.push({ voice: 'kendang', freq: 430, to: 300, dur: 0.07, gain: 0.18 });
  if (beat % 4 === 0) notes.push({ voice: 'kenong', freq, dur: 1, gain: 0.2 });
  if (beat === 0) notes.push({ voice: 'gong', freq: SCALE[0] / 4, dur: 3, gain: 0.4 });
  // bamboo angklung answers at the end of each phrase
  if (beat % 4 === 3) notes.push({ voice: 'angklung', freq: freq * 2, dur: 0.45, gain: 0.18 });
  return notes;
}

/** Day music from six to six, the night track otherwise. */
export const trackFor = (minuteOfDay: number): 'day' | 'night' => (minuteOfDay >= 6 * 60 && minuteOfDay < 18 * 60 ? 'day' : 'night');

/** The night: the same tune, sparse and soft, with a bamboo flute (suling) over it and no drum. */
export function nightStep(step: number): Note[] {
  const degree = BALUNGAN[step % BALUNGAN.length];
  const notes: Note[] = [];
  if (step % 4 === 0) notes.push({ voice: 'saron', freq: SCALE[degree], dur: 1.6, gain: 0.2 });
  if (step % 8 === 2) notes.push({ voice: 'suling', freq: SCALE[degree] * 2, dur: 2.2, gain: 0.16, attack: 0.25 });
  if (step % GONGAN_STEPS === 0) notes.push({ voice: 'gong', freq: SCALE[0] / 4, dur: 4, gain: 0.3 });
  return notes;
}

/** Seconds a change of track takes (GDD §10.1). */
export const FADE_SECONDS = 2;

/** One step of a track; for a short while after a change the other track dies away under it. */
export function musicStep(track: 'day' | 'night', step: number, sinceChange = Infinity): Note[] {
  const [now, old] = track === 'day' ? [gamelanStep, nightStep] : [nightStep, gamelanStep];
  const k = ((sinceChange + 1) * STEP_SECONDS) / FADE_SECONDS;
  if (k >= 1) return now(step);
  const at = (notes: Note[], level: number) => notes.map((n) => ({ ...n, gain: n.gain * level }));
  return [...at(now(step), k), ...at(old(step), 1 - k)];
}

/** A quick run up and down the angklung for a level-up, about eight seconds with its ring. */
export function celebrationNotes(): Array<Note & { at: number }> {
  const run = [0, 1, 2, 3, 4, 3, 4, 4, 2, 3, 4, 4];
  return run.map((degree, i) => ({ voice: 'angklung', freq: SCALE[degree] * 2, dur: i === run.length - 1 ? 2.5 : 0.7, gain: 0.45, at: i * 0.42 }));
}
