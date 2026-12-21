import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import type { GameState } from '@/domain/world/starterWorld';
import { townState as createInitialGameState } from '../fixtures/town';

const start = (patch: Partial<GameState> = {}) =>
  new GameController({ ...createInitialGameState(1000), ...patch });
const upgrade = (c: GameController) => c.dispatch({ type: 'UPGRADE_LUMBUNG' });

describe('lumbung upgrades (GDD v3 §4.4)', () => {
  it('takes exactly two of each building material for the first upgrade', () => {
    const c = start({ materials: { paku: 3, papan: 2, genteng: 2 } });
    expect(upgrade(c).ok).toBe(true);
    expect(c.getState().inventory.capacity).toBe(75);
    expect(c.getState().materials).toEqual({ paku: 1, papan: 0, genteng: 0 });
    expect(c.getState().currency).toBe(300);
  });

  it('asks for one more of each every time', () => {
    const c = start({ materials: { paku: 5, papan: 5, genteng: 5 } });
    upgrade(c);
    expect(upgrade(c).ok).toBe(true);
    expect(c.getState().inventory.capacity).toBe(100);
    expect(c.getState().materials).toEqual({ paku: 0, papan: 0, genteng: 0 });
  });

  it('takes nothing when one material is short', () => {
    const c = start({ materials: { paku: 2, papan: 2, genteng: 1 } });
    expect(upgrade(c)).toEqual({ ok: false, error: 'MATERIALS_SHORT' });
    expect(c.getState().materials.paku).toBe(2);
    expect(c.getState().inventory.capacity).toBe(50);
  });
});
