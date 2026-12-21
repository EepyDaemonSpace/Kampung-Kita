import { describe, expect, it } from 'vitest';
import { townState as createInitialGameState } from '../fixtures/town';
import { MemorySaveAdapter } from '@/persistence/indexeddb/idbSaveAdapter';
import { createSavePayload, parseAndMigrateSave } from '@/persistence/migrations/saveSchema';

const v4 = () => {
  const state = createInitialGameState(1000);
  const payload = createSavePayload(state, 3, 1000);
  const old: Record<string, unknown> = { ...payload.state, materials: { patok: 3, cangkul: 2, parang: 1, kayu: 1 } };
  delete old.logging;
  delete old.axe;
  return { ...payload, schemaVersion: 4, state: old };
};

describe('save v5: logging', () => {
  it('loads a save made before materials existed', () => {
    const old = structuredClone(createSavePayload(createInitialGameState(1000), 1, 1000)) as { state: Record<string, unknown> };
    delete old.state.materials;
    const res = parseAndMigrateSave(old);
    expect(res.ok && res.payload.state.materials).toEqual({});
  });

  it('upgrades a v4 save: stakes and hoes become wood, nothing else is lost', () => {
    const res = parseAndMigrateSave(v4());
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const s = res.payload.state;
    expect(s.materials).toEqual({ parang: 1, kayu: 11 });
    expect([s.logging, s.axe]).toEqual([[], 1]);
    expect(s.cropPlots).toEqual(createInitialGameState(1000).cropPlots);
  });

  it('keeps work in progress through a save, and keeps the v4 copy', async () => {
    const adapter = new MemorySaveAdapter();
    adapter.store.set('guest_primary', v4());
    const state = { ...createInitialGameState(1000), logging: [{ patch: '5,0', readyAt: 5000 }], axe: 2 as const };
    await adapter.save(createSavePayload(state, 4, 2000));
    const loaded = await adapter.load();
    expect(loaded?.schemaVersion).toBe(6);
    expect(loaded?.state.logging).toEqual(state.logging);
    expect(loaded?.state.axe).toBe(2);
    expect(adapter.store.get('guest_pre_v6')).toMatchObject({ schemaVersion: 4 });
  });
});
