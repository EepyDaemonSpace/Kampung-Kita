import { LEVEL_XP } from '@/data/balance/economy';
import { describe, expect, it, vi } from 'vitest';
import v3 from '../fixtures/save-v3.json';
import { townState as createInitialGameState } from '../fixtures/town';
import { MemorySaveAdapter } from '@/persistence/indexeddb/idbSaveAdapter';
import { createSavePayload, parseAndMigrateSave } from '@/persistence/migrations/saveSchema';

function migrated() {
  const res = parseAndMigrateSave(structuredClone(v3));
  if (!res.ok) throw new Error(res.error);
  return res.payload.state;
}

describe('save v3 -> v4', () => {
  it('pays out what no longer exists and keeps the rest of the money', () => {
    // 500 + flour mill 280 + market stall 350 + 3 wheat at 6
    expect(migrated().currency).toBe(1148);
  });

  it('renames goods and brings shop stock and unfinished jobs into the lumbung', () => {
    const { items, capacity } = migrated().inventory;
    expect(items).toEqual({
      padi: 4,
      telur: 2,
      beras: 3 + 2 + 2 + 2, // stock + tray + running job + queued job
      tepung_beras: 2,
      roti: 5,
    });
    expect(capacity).toBeGreaterThanOrEqual(Object.values(items).reduce((a, b) => a + b, 0));
  });

  it('turns each old field into four and renames buildings and herds', () => {
    const state = migrated();
    const ids = state.world.buildings.map((b) => b.definitionId).sort();
    expect(ids).toEqual(['kandang_ayam', 'lumbung', 'penggilingan', 'rumah', 'sawah', 'sawah', 'sawah', 'sawah', 'warung']);
    expect(state.cropPlots.map((p) => p.status).sort()).toEqual(['EMPTY', 'EMPTY', 'EMPTY', 'GROWING']);
    expect(state.cropPlots.find((p) => p.status === 'GROWING')).toMatchObject({ cropId: 'padi', readyAt: 61000 });
    expect(state.livestock[0].definitionId).toBe('kandang_ayam');
    expect(state.livestock[0].animals.map((a) => a.status)).toEqual(['PRODUCING', 'IDLE', 'IDLE']);
    expect(state.factories).toEqual([
      { buildingInstanceId: 'bldg_4', buildingTypeId: 'penggilingan', slots: 2, jobs: [] },
    ]);
  });

  it('caps the old level at 3', () => {
    const state = migrated();
    expect(state.level).toBe(3);
    expect(state.xp).toBe(LEVEL_XP[2]);
    expect(state.population).toBe(10);
  });

  it('warns about an unknown good instead of failing', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    migrated();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('old_thing'));
    warn.mockRestore();
  });

  it('keeps a copy of the old save when the new one is written over it', async () => {
    const adapter = new MemorySaveAdapter();
    adapter.store.set('guest_primary', structuredClone(v3));
    for (let i = 1; i <= 5; i++) await adapter.save(createSavePayload(createInitialGameState(i), i, i));
    expect(adapter.store.get('guest_pre_v6')).toEqual(v3);
  });
});
