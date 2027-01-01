/** The sounds of what is on screen (GDD §10): fields and the market, synthesised like the music. */
import type { Weather } from '@/domain/weather/weather';
import type { Note } from './gamelan';

export interface Heard {
  field: boolean;
  market: boolean;
  weather?: Weather;
}

/** What one second of ambience holds. `step` alone decides it, so it never needs chance. */
export function ambienceNotes(step: number, heard: Heard, night: boolean): Array<Note & { at: number }> {
  const notes: Array<Note & { at: number }> = [];
  if (heard.weather === 'panas' && !night && step % 3 === 0) {
    for (let at = 0; at < 0.6; at += 0.05) notes.push({ voice: 'cicada', freq: 5200, dur: 0.035, gain: 0.04, at });
  }
  // birds shelter from the rain
  if (heard.field && !night && heard.weather !== 'hujan') {
    // two quick rising chirps, and now and then a second, lower bird
    if (step % 4 === 0) for (const at of [0, 0.18]) notes.push({ voice: 'bird', freq: 2300, to: 3100, dur: 0.12, gain: 0.12, at });
    if (step % 7 === 3) notes.push({ voice: 'bird', freq: 2400, to: 1800, dur: 0.25, gain: 0.09, at: 0.4 });
  }
  if (heard.field && night && step % 2 === 0) {
    for (const at of [0, 0.08, 0.16]) notes.push({ voice: 'cricket', freq: 4200, dur: 0.05, gain: 0.05, at });
  }
  // the market is shut at night
  if (heard.market && !night) {
    if (step % 3 === 1) {
      [220, 262, 196].forEach((freq, i) => notes.push({ voice: 'murmur', freq, to: freq * 1.08, dur: 0.22, gain: 0.1, attack: 0.05, at: i * 0.25 }));
    }
    if (step % 11 === 5) notes.push({ voice: 'bell', freq: 880, dur: 0.8, gain: 0.08, at: 0.6 });
  }
  return notes;
}
