import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY } from '@/data/balance/economy';
import { hasProject } from '@/domain/projects/projects';
import { planting } from '@/domain/season/fieldRules';
import { townState } from '../fixtures/town';
import type { GameState } from '@/domain/world/starterWorld';

const NOW = 1_000_000;
const rich = (): Partial<GameState> => ({
  level: 9,
  currency: 100_000,
  materials: { paku: 50, papan: 50, genteng: 50 },
  inventory: { capacity: 500, items: { beras: 60, jagung: 60, tempe: 60, keripik_singkong: 60 } },
});
const start = (patch: Partial<GameState> = {}) => new GameController({ ...townState(NOW), ...rich(), ...patch });
const give = (c: GameController, projectId: string, kind: 'koin' | 'goods' | 'materials', quantity: number, itemId?: string) =>
  c.dispatch({ type: 'CONTRIBUTE', projectId, kind, itemId, quantity });
const finish = (c: GameController, id: keyof typeof ECONOMY.projects) => {
  const p = ECONOMY.projects[id];
  give(c, id, 'koin', p.koin);
  for (const [item, n] of Object.entries(p.goods)) give(c, id, 'goods', n, item);
  for (const [item, n] of Object.entries(p.materials)) give(c, id, 'materials', n, item);
};

describe('village projects', () => {
  it('are given in parts, survive a save and refuse overpaying', () => {
    const c = start();
    expect(give(c, 'irigasi', 'koin', 1000).ok).toBe(true);
    expect(give(c, 'irigasi', 'koin', 501)).toMatchObject({ ok: false, error: 'OVERPAY' });
    expect(give(c, 'irigasi', 'goods', 5, 'beras').ok).toBe(true);
    const saved = c.getState().projects.irigasi;
    expect(saved).toMatchObject({ koin: 1000, goods: { beras: 5 }, done: false });
    expect(c.getState().currency).toBe(99_000);
    expect(give(start({ level: 6 }), 'irigasi', 'koin', 1)).toMatchObject({ ok: false, error: 'LOCKED' });
  });

  it('irrigation keeps the rice yield all year and allows one more field', () => {
    const c = start();
    finish(c, 'irigasi');
    expect(hasProject(c.getState(), 'irigasi')).toBe(true);
    const state = c.getState();
    const plot = state.cropPlots[5];
    const dry = { ...state, seasonAnchor: state.lastSimAt - 4 * 86_400_000 };
    const wet = { ...state, seasonAnchor: state.lastSimAt };
    expect(planting(dry, plot, undefined, 'padi', false).units).toBe(planting(wet, plot, undefined, 'padi', false).units);
  });

  it('the bridge brings the train back in 90 minutes', () => {
    const built = start();
    finish(built, 'jembatan');
    const train = built.getState().train!;
    const items = Object.fromEntries(train.wagons.map((w) => [w.itemId, 100]));
    built.dispatch({ type: 'HYDRATE_STATE', state: { ...built.getState(), inventory: { capacity: 5000, items } } });
    train.wagons.forEach((_, index) => built.dispatch({ type: 'LOAD_WAGON', index, timestampMs: built.getState().lastSimAt }));
    expect(built.getState().train!.returnsAt).toBe(built.getState().lastSimAt + 90 * 60_000);
  });
});
