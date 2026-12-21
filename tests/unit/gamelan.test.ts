import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { GONGAN_STEPS, gamelanStep, nightStep, SCALE, STEP_SECONDS } from '@/game/audio/gamelan';
import { townState as createInitialGameState } from '../fixtures/town';

const voices = (step: number) => gamelanStep(step).map((n) => n.voice);

describe('gamelan loop', () => {
  it('marks the cycle with a gong and each quarter with a kenong', () => {
    expect(voices(0)).toContain('gong');
    expect(voices(GONGAN_STEPS)).toContain('gong');
    expect(voices(1)).not.toContain('gong');
    for (let step = 0; step < GONGAN_STEPS; step += 4) expect(voices(step)).toContain('kenong');
  });

  it('plays the same scale notes every cycle', () => {
    for (let step = 0; step < GONGAN_STEPS * 4; step++) {
      for (const note of gamelanStep(step)) {
        if (note.voice !== 'gong' && note.voice !== 'kendang') expect(SCALE.flatMap((f) => [f, f * 2])).toContain(note.freq);
      }
      expect(gamelanStep(step)).toEqual(gamelanStep(step + GONGAN_STEPS * 4));
    }
  });

  it('sounds cheerful by day: brisk, in a major scale, with a hand drum that rests at night', () => {
    expect(STEP_SECONDS).toBeLessThanOrEqual(0.35);
    expect(SCALE[2] / SCALE[0]).toBeCloseTo(5 / 4, 1);
    const drummed = (track: typeof gamelanStep) => Array.from({ length: GONGAN_STEPS }, (_, step) => track(step)).flat().some((n) => n.voice === 'kendang');
    expect(drummed(gamelanStep)).toBe(true);
    expect(drummed(nightStep)).toBe(false);
  });
});

describe('sound events', () => {
  it('announces a delivered order and a departing train', () => {
    const c = new GameController({
      ...createInitialGameState(1000),
      level: 5,
      inventory: { capacity: 200, items: { padi: 50, beras: 50, jagung: 50, singkong: 50 } },
    });
    const seen: string[] = [];
    c.events.subscribe((e) => seen.push(e.type));
    c.dispatch({ type: 'COMPLETE_ORDER', orderId: c.getState().orders[0].id });
    for (const index of [0, 1, 2]) c.dispatch({ type: 'LOAD_WAGON', index, timestampMs: 1000 });
    expect(seen).toContain('ORDER_COMPLETED');
    expect(seen.filter((t) => t === 'TRAIN_SENT')).toHaveLength(1);
  });
});
