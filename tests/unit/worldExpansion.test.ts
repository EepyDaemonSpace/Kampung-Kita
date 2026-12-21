/**
 * Implements GDD decision D-12 (design/gdd/..., section 41.2): a 32x32 world cut into
 * 16 parcels that open by connection, player level, population and Koin.
 */
import { describe, expect, it } from 'vitest';
import v3 from '../fixtures/save-v3.json';
import { GameController } from '@/application/controllers/gameController';
import {
  PARCEL_DEFINITIONS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '@/data/world/parcels';
import {
  createInitialGameState,
  createStarterWorld,
} from '@/domain/world/starterWorld';
import {
  CURRENT_SAVE_SCHEMA_VERSION,
  createSavePayload,
  parseAndMigrateSave,
} from '@/persistence/migrations/saveSchema';


const grid = <T>(w: number, h: number, f: (x: number, y: number) => T): T[][] =>
  Array.from({ length: h }, (_, y) => Array.from({ length: w }, (__, x) => f(x, y)));

describe('parcel data', () => {
  it('covers the 94x62 land exactly once with no overlap', () => {
    const seen = grid(WORLD_WIDTH, WORLD_HEIGHT, () => 0);
    for (const p of PARCEL_DEFINITIONS) {
      for (let y = p.y; y < p.y + p.height; y++) {
        for (let x = p.x; x < p.x + p.width; x++) seen[y][x] += 1;
      }
    }
    for (let y = 0; y < WORLD_HEIGHT; y++) {
      for (let x = 0; x < WORLD_WIDTH; x++) {
        const isLand = x < WORLD_WIDTH - 2 && y < WORLD_HEIGHT - 2;
        expect(seen[y][x], `cell ${x},${y}`).toBe(isLand ? 1 : 0);
      }
    }
  });

  it('has a free starter parcel plus thirty-three gated parcels with unique ids', () => {
    expect(PARCEL_DEFINITIONS).toHaveLength(34);
    expect(new Set(PARCEL_DEFINITIONS.map((p) => p.id)).size).toBe(34);
    expect([WORLD_WIDTH, WORLD_HEIGHT]).toEqual([96, 64]);
    const starter = PARCEL_DEFINITIONS.find((p) => p.id === 'starter');
    expect(starter).toMatchObject({ x: 0, y: 0, width: 10, height: 10, unlockCost: 0 });
  });

  it('never asks for a lower level or population on a costlier parcel', () => {
    const gated = PARCEL_DEFINITIONS.filter((p) => p.id !== 'starter').sort(
      (a, b) => a.unlockCost - b.unlockCost,
    );
    for (let i = 1; i < gated.length; i++) {
      expect(gated[i].unlockLevel).toBeGreaterThanOrEqual(gated[i - 1].unlockLevel);
      expect(gated[i].requiresPopulation).toBeGreaterThanOrEqual(
        gated[i - 1].requiresPopulation,
      );
    }
  });

  it('opens the first two parcels at level 1 with no population gate', () => {
    for (const id of ['east', 'south']) {
      const p = PARCEL_DEFINITIONS.find((d) => d.id === id)!;
      expect(p.unlockLevel).toBe(1);
      expect(p.requiresPopulation).toBe(0);
    }
  });
});

describe('starter world', () => {
  it('is a 96x64 rectangle with water on the two east and south edges', () => {
    const w = createStarterWorld();
    expect(w.width).toBe(96);
    expect(w.height).toBe(64);
    expect(w.terrain[0][94]).toBe('water');
    expect(w.terrain[63][0]).toBe('water');
    expect(w.terrain[0][93]).not.toBe('water');
  });

  it('starts with only the 10x10 starter parcel unlocked', () => {
    const w = createStarterWorld();
    const open = w.unlockedCells.flat().filter(Boolean).length;
    expect(open).toBe(100);
    expect(w.parcels.filter((p) => p.unlocked).map((p) => p.id)).toEqual(['starter']);
  });
});

describe('save schema with the larger world', () => {
  it('round-trips a fresh world with the new parcel fields', () => {
    const payload = createSavePayload(createInitialGameState(1000), 1, 1000);
    expect(payload.schemaVersion).toBe(CURRENT_SAVE_SCHEMA_VERSION);
    expect(CURRENT_SAVE_SCHEMA_VERSION).toBe(6);
    expect(payload.state.world.parcels).toHaveLength(34);
  });

  it('migrates a v2 16x16 save without losing buildings, roads or opened land', () => {
    const base = v3.state; // old building names, as a real v2 save has
    const legacyTerrain = grid(16, 16, (x, y) => {
      if (x >= 14) return 'water' as const;
      if (x === 12 && y === 3) return 'road' as const; // a road the player built
      if (y === 5 || x === 5) return 'road' as const;
      return 'grass' as const;
    });
    const legacyWorld = {
      width: 16,
      height: 16,
      terrain: legacyTerrain,
      unlockedCells: grid(16, 16, (x, y) => (x < 10 && y < 10) || (x >= 10 && y < 10)),
      buildings: base.world.buildings,
      parcels: [
        { id: 'starter', x: 0, y: 0, width: 10, height: 10, unlocked: true, unlockCost: 0 },
        { id: 'east', x: 10, y: 0, width: 6, height: 10, unlocked: true, unlockCost: 500 },
        { id: 'south', x: 0, y: 10, width: 10, height: 6, unlocked: false, unlockCost: 500 },
      ],
    };

    const res = parseAndMigrateSave({
      schemaVersion: 2,
      savedAt: 1000,
      revision: 7,
      state: { ...structuredClone(base), world: legacyWorld },
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const w = res.payload.state.world;
    expect(res.payload.schemaVersion).toBe(CURRENT_SAVE_SCHEMA_VERSION);
    expect(res.payload.revision).toBe(7);
    expect([w.width, w.height]).toEqual([96, 64]);
    // 8 old buildings: two refunded, one rice field becomes four sawah
    expect(w.buildings).toHaveLength(9);
    expect(w.terrain[3][12]).toBe('road'); // player road kept
    expect(w.terrain[2][14]).toBe('grass'); // old inland water becomes land
    expect(w.terrain[0][94]).toBe('water'); // new edge water
    expect(w.terrain[0][31]).toBe('grass'); // what used to be the sea edge is land now
    expect(w.unlockedCells[2][12]).toBe(true); // opened east parcel kept
    expect(w.unlockedCells[12][2]).toBe(false); // south still locked
    expect(w.parcels).toHaveLength(34);
    expect(w.parcels.find((p) => p.id === 'east')!.unlocked).toBe(true);
    expect(w.parcels.find((p) => p.id === 'south')).toMatchObject({
      unlocked: false,
      unlockCost: 800,
      unlockLevel: 1,
    });
    expect(w.parcels.find((p) => p.id === 'cape')).toMatchObject({
      unlocked: false,
      unlockLevel: 15,
      requiresPopulation: 100,
    });
  });
});

describe('bigger island', () => {
  it('widens a saved 64x64 town into the rectangle, keeping its open land', () => {
    const state = createInitialGameState(1000);
    const old = createStarterWorld(64, 64);
    old.unlockedCells[60][60] = true;
    const payload = createSavePayload(state, 1, 1000);
    const saved = { ...payload, state: { ...payload.state, world: { ...old, buildings: state.world.buildings } } };
    const res = parseAndMigrateSave(structuredClone(saved));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const w = res.payload.state.world;
    expect([w.width, w.height]).toEqual([96, 64]);
    expect(w.unlockedCells[60][60]).toBe(true);
    expect(w.terrain[0][63]).toBe('grass'); // the old sea edge is land now
  });


  it('grows a saved 32x32 town without losing anything', () => {
    const state = createInitialGameState(1000);
    const old = createStarterWorld(32, 32);
    const payload = createSavePayload(state, 1, 1000);
    const saved = { ...payload, state: { ...payload.state, world: { ...old, buildings: state.world.buildings } } };
    const res = parseAndMigrateSave(structuredClone(saved));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const w = res.payload.state.world;
    expect([w.width, w.height]).toEqual([96, 64]);
    expect(w.buildings).toEqual(state.world.buildings);
    expect(w.unlockedCells.flat().filter(Boolean)).toHaveLength(100);
    expect(w.parcels).toHaveLength(34);
  });
});
