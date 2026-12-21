/** v5 -> v6 (GDD v4 §12): a saved town keeps everything, and every building it has can still run. */
import { describe, expect, it } from 'vitest';
import { crew, demand, supply } from '@/domain/town/workers';
import { createSavePayload, CURRENT_SAVE_SCHEMA_VERSION, parseAndMigrateSave } from '@/persistence/migrations/saveSchema';
import { townState } from '../fixtures/town';

const v5 = () => {
  const state = { ...townState(1000), population: 10 };
  state.world.buildings.push({ instanceId: 'bldg_90', definitionId: 'kandang_ayam', originX: 4, originY: 8, footprint: { width: 2, height: 2 }, placedAt: 0, readyAt: 0, level: 1 });
  const payload = JSON.parse(JSON.stringify(createSavePayload(state, 3)));
  payload.schemaVersion = 5;
  delete payload.state.grantedWorkers;
  delete payload.state.paused;
  return payload;
};

describe('save v6', () => {
  it('grants workers for every building already standing', () => {
    const res = parseAndMigrateSave(v5());
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const { state } = res.payload;
    expect(res.payload.schemaVersion).toBe(CURRENT_SAVE_SCHEMA_VERSION);
    expect(CURRENT_SAVE_SCHEMA_VERSION).toBe(6);
    expect(demand(state)).toBe(4); // the mill and the coop
    expect(supply(state)).toBeGreaterThanOrEqual(demand(state));
    expect(state.paused).toEqual([]);
    expect(state.currency).toBe(v5().state.currency);
    expect(state.world.buildings).toHaveLength(v5().state.world.buildings.length);
  });

  it('counts a workshop and a pen, but not a house', () => {
    const of = (definitionId: string, level = 1) => crew({ definitionId, level } as never);
    expect([of('penggilingan'), of('penggilingan', 3), of('kandang_ayam'), of('kandang_komodo'), of('rumah')]).toEqual([2, 2, 2, 2, 0]); // a level adds no hands
  });
});

describe('a v6 save without a larder', () => {
  it('counts as just fed, not as hungry since 1970', () => {
    const payload = JSON.parse(JSON.stringify(createSavePayload(townState(5_000_000), 1)));
    delete payload.state.food;
    delete payload.state.taxAt;
    const res = parseAndMigrateSave(payload);
    expect(res.ok && res.payload.state.food).toEqual({ value: 100, at: 5_000_000 });
    expect(res.ok && res.payload.state.taxAt).toBe(5_000_000);
  });
});
