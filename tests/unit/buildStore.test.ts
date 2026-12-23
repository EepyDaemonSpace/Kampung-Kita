import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ownedBuildings, placeStored, storeBuilding } from '@/domain/world/store';
import type { GameState } from '@/domain/world/starterWorld';
import { createSavePayload, parseAndMigrateSave } from '@/persistence/migrations/saveSchema';
import { townState } from '../fixtures/town';

const NOW = 1_700_000_000_000;
const HOUR = 3_600_000;
const MILL = 'bldg_9'; // 2x2 at (1, 6)
const HOUSE = 'bldg_7';
const town = (): GameState => ({ ...townState(NOW), lastSimAt: NOW });
const ok = (r: ReturnType<typeof storeBuilding>): GameState => {
  if (!r.ok) throw new Error(r.error);
  return r.state;
};

describe('build store (GDD v4 §4.11)', () => {
  it('keeps a house with its level and residents, and gives it back for nothing', () => {
    const start = town();
    start.world.buildings = start.world.buildings.map((b) => (b.instanceId === HOUSE ? { ...b, level: 2 } : b));
    const stored = ok(storeBuilding(start, HOUSE));
    expect(stored.world.buildings.some((b) => b.instanceId === HOUSE)).toBe(false);
    expect([stored.population, stored.currency]).toEqual([start.population, start.currency]);
    const back = ok(placeStored(stored, HOUSE, 8, 7));
    expect(back.world.buildings.find((b) => b.instanceId === HOUSE)).toMatchObject({ level: 2, originX: 8, originY: 7 });
    expect([back.stored, back.currency]).toEqual([[], start.currency]);
  });

  it('pauses the queue while stored', () => {
    const start = town();
    start.factories = start.factories.map((f) => (f.buildingInstanceId === MILL ? { ...f, jobs: [{ recipeId: 'recipe_beras', startedAt: NOW, readyAt: NOW + HOUR }] } : f));
    const stored = ok(storeBuilding(start, MILL));
    expect(stored.factories.some((f) => f.buildingInstanceId === MILL)).toBe(false);
    const back = ok(placeStored({ ...stored, lastSimAt: NOW + 5 * HOUR }, MILL, 8, 7));
    expect(back.factories.find((f) => f.buildingInstanceId === MILL)!.jobs[0]).toMatchObject({ startedAt: NOW + 5 * HOUR, readyAt: NOW + 6 * HOUR });
  });

  it('refuses what is unfinished, an occupied spot and a full store', () => {
    const start = town();
    const building = { ...start, world: { ...start.world, buildings: start.world.buildings.map((b) => (b.instanceId === MILL ? { ...b, readyAt: NOW + 1 } : b)) } };
    expect(storeBuilding(building, MILL)).toMatchObject({ ok: false, error: 'UNDER_CONSTRUCTION' });
    const stored = ok(storeBuilding(start, MILL));
    const house = stored.world.buildings.find((b) => b.instanceId === HOUSE)!;
    expect(placeStored(stored, MILL, house.originX, house.originY)).toMatchObject({ ok: false, error: 'COLLISION' });
    const full = { ...start, stored: Array.from({ length: 20 }, () => stored.stored[0]) };
    expect(storeBuilding(full, MILL)).toMatchObject({ ok: false, error: 'STORE_FULL' });
  });

  it('a stored building still counts as owned, so it cannot be had twice', () => {
    const warung = town().world.buildings.find((b) => b.definitionId === 'warung')!;
    const stored = ok(storeBuilding(town(), warung.instanceId));
    expect(ownedBuildings(stored).some((b) => b.definitionId === 'warung')).toBe(true);
    const c = new GameController({ ...stored, currency: 99_999, level: 30 });
    expect(c.dispatch({ type: 'PLACE_BUILDING', definitionId: 'warung', originX: 8, originY: 7, timestampMs: NOW })).toMatchObject({ ok: false, error: 'MAX_COUNT_REACHED' });
  });

  it('survives a save, and an old save opens with an empty store', () => {
    const stored = ok(storeBuilding(town(), MILL));
    const res = parseAndMigrateSave(createSavePayload(stored, 1, NOW));
    expect(res.ok && res.payload.state.stored).toEqual(stored.stored);
    const old = createSavePayload(town(), 1, NOW) as unknown as { state: Record<string, unknown> };
    delete old.state.stored;
    const opened = parseAndMigrateSave(old);
    expect(opened.ok && opened.payload.state.stored).toEqual([]);
  });
});
