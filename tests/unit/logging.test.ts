import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import { validatePlacement } from '@/domain/world/placement';
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY } from '@/data/balance/economy';
import { isFertile, patchBlocker, patchType } from '@/domain/forest/logging';
import { forestSpots } from '@/game/rendering/islandShape';
import type { GameState } from '@/domain/world/starterWorld';
import { townState as createInitialGameState } from '../fixtures/town';

const NOW = 1_000_000;
/** The first patch east of the 10x10 camp: tiles (10, 0) to (11, 1). */
const BUSH = { x: 10, y: 0 };
const poor = (patch: Partial<GameState> = {}): GameState => ({ ...createInitialGameState(NOW), currency: 0, level: 1, population: 0, ...patch });
const start = (c: GameController, at = BUSH, ms = NOW) => c.dispatch({ type: 'START_LOGGING', ...at, timestampMs: ms });
const haul = (c: GameController, at = BUSH, ms = NOW) => c.dispatch({ type: 'HAUL_LOGS', ...at, timestampMs: ms });
const open = (s: GameState, x: number, y: number) => s.world.unlockedCells[y][x];

describe('logging the forest', () => {
  it('opens a bush patch beside the camp with no koin, level or people', () => {
    const c = new GameController(poor());
    expect(patchType(c.getState().orderSeed, 5, 0)).toBe('semak');
    expect(start(c).ok).toBe(true);
    const ready = NOW + ECONOMY.forest.patches.semak.minutes * 60_000;
    expect(haul(c, BUSH, ready - 1)).toEqual({ ok: false, error: 'NOT_READY' });
    expect(open(c.getState(), 10, 0)).toBe(false); // nothing can be built until it is hauled
    expect(haul(c, BUSH, ready).ok).toBe(true);
    const s = c.getState();
    expect([open(s, 10, 0), open(s, 11, 1)]).toEqual([true, true]);
    expect(s.logging).toEqual([]);
    expect(s.currency).toBe(0);
  });

  it('keeps the woodcutter busy until the wood is hauled', () => {
    const c = new GameController(poor());
    start(c);
    expect(start(c, { x: 10, y: 2 })).toEqual({ ok: false, error: 'NO_WOODCUTTER' });
    haul(c, BUSH, NOW + 3 * 60_000);
    expect(start(c, { x: 10, y: 2 }, NOW + 3 * 60_000).ok).toBe(true);
  });

  it('refuses a patch that does not touch open land, or lies off the island', () => {
    const c = new GameController(poor());
    expect(start(c, { x: 20, y: 20 })).toEqual({ ok: false, error: 'NOT_BESIDE_LAND' });
    expect(start(c, { x: 95, y: 0 })).toEqual({ ok: false, error: 'OFF_LAND' });
    expect(start(c, { x: 0, y: 0 })).toEqual({ ok: false, error: 'ALREADY_OPEN' });
  });

  it('gives the same patches for the same save, with every kind about its share', () => {
    const counts: Record<string, number> = {};
    let fertile = 0;
    for (let px = 6; px < 46; px++) {
      for (let py = 0; py < 31; py++) {
        counts[patchType(77, px, py)] = (counts[patchType(77, px, py)] ?? 0) + 1;
        if (isFertile(77, px, py)) fertile++;
        expect(patchType(77, px, py)).toBe(patchType(77, px, py));
      }
    }
    for (const [type, p] of Object.entries(ECONOMY.forest.patches)) expect(counts[type] / 1240).toBeCloseTo(p.share, 1);
    expect(fertile / 1240).toBeCloseTo(ECONOMY.forest.fertileChance, 1);
  });

  it('needs a sharpened axe for old trees, paid in wood and a parang', () => {
    const c = new GameController(poor({ materials: { kayu: 10, parang: 1 } }));
    let old: { x: number; y: number } | undefined;
    for (let py = 3; py < 5 && !old; py++) if (patchType(c.getState().orderSeed, 5, py) === 'pohon_tua') old = { x: 10, y: py * 2 };
    for (let seed = 1; !old && seed < 500; seed++) {
      if (patchType(seed, 5, 3) === 'pohon_tua') {
        c.dispatch({ type: 'HYDRATE_STATE', state: { ...c.getState(), orderSeed: seed } });
        old = { x: 10, y: 6 };
      }
    }
    expect(patchBlocker(c.getState(), 5, old!.y / 2)).toBe('NEEDS_TOOL');
    expect(c.dispatch({ type: 'SHARPEN_AXE' }).ok).toBe(true);
    expect(c.getState().materials).toEqual({ kayu: 0, parang: 0 });
    expect(patchBlocker(c.getState(), 5, old!.y / 2)).toBeNull();
  });

  it('can be finished at once with jamu', () => {
    const c = new GameController(poor({ jamu: 1 }));
    start(c);
    expect(c.dispatch({ type: 'USE_JAMU', target: { kind: 'logging', ...BUSH } }).ok).toBe(true);
    expect(haul(c).ok).toBe(true);
  });
});

describe('logging on the map', () => {
  it('shows what grows in the patches near open land, so the player can choose', () => {
    const state = createInitialGameState(NOW);
    const spots = forestSpots(state.world, state.orderSeed);
    const bush = spots.filter((s) => s.x >= 10 && s.x < 12 && s.y < 2); // patch (5, 0) is always bush
    expect(bush.length).toBeGreaterThan(0);
    expect(new Set(bush.map((s) => s.tree))).toEqual(new Set(['deco_bush']));
  });

  it('builds a woodcutter hut from wood, which lets two patches be logged at once', () => {
    const c = new GameController(poor({ currency: 500, materials: { kayu: 9 } }));
    const free = Array.from({ length: 81 }, (_, i) => ({ originX: i % 9, originY: Math.floor(i / 9) })).find(
      (at) => validatePlacement(c.getState().world, STARTER_BUILDINGS.rumah_penebang, at.originX, at.originY, 500, 1, 10).valid,
    )!;
    const place = () => c.dispatch({ type: 'PLACE_BUILDING', definitionId: 'rumah_penebang', ...free, timestampMs: NOW });
    expect(place()).toEqual({ ok: false, error: 'INSUFFICIENT_INPUTS' });
    c.dispatch({ type: 'HYDRATE_STATE', state: { ...c.getState(), materials: { kayu: 10 } } });
    expect(place().ok).toBe(true);
    expect(c.getState().materials.kayu).toBe(0);
    expect(start(c).ok).toBe(true);
    expect(start(c, { x: 10, y: 2 }).ok).toBe(true);
  });
});
