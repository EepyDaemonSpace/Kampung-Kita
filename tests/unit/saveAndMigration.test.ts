import { describe, expect, it } from 'vitest';
import { townState as createInitialGameState } from '../fixtures/town';
import { MemorySaveAdapter } from '@/persistence/indexeddb/idbSaveAdapter';
import { parseAndMigrateSave } from '@/persistence/migrations/saveSchema';
import { SaveManager } from '@/persistence/save-manager/saveManager';

describe('save schema, rolling backups, and corrupt recovery (GDD §23.3)', () => {
  it('never writes while the stored game is still loading, so a new town cannot overwrite it', async () => {
    const adapter = new MemorySaveAdapter();
    const rich = createInitialGameState(1_000_000);
    await new SaveManager(adapter).saveGame({ ...rich, currency: 999 }, 1_000_000);

    // the next visit: the game starts fresh and ticks while the stored save is still on its way
    const manager = new SaveManager(adapter);
    const loading = manager.loadGame();
    await manager.saveGame(createInitialGameState(1_000_100), 1_000_100);
    expect((await loading)?.state.currency).toBe(999);
    expect((await adapter.load())?.state.currency).toBe(999);

    await manager.saveGame({ ...rich, currency: 1000 }, 1_000_200);
    expect((await adapter.load())?.state.currency).toBe(1000);
  });

  it('keeps saving off until the sign-in is read too, since the stored town is not on screen before that', async () => {
    const adapter = new MemorySaveAdapter();
    const rich = createInitialGameState(1_000_000);
    await new SaveManager(adapter).saveGame({ ...rich, currency: 999 }, 1_000_000);

    const manager = new SaveManager(adapter);
    let signInRead = () => {};
    const loading = manager.loadGame(new Promise<void>((resolve) => (signInRead = resolve)));
    await new Promise((resolve) => setTimeout(resolve)); // the store has long answered
    await manager.saveGame(createInitialGameState(1_000_100), 1_000_100);
    expect((await adapter.load())?.state.currency).toBe(999);

    signInRead();
    expect((await loading)?.state.currency).toBe(999);
    await manager.saveGame({ ...rich, currency: 1000 }, 1_000_200);
    expect((await adapter.load())?.state.currency).toBe(1000);
  });

  it('validates and round-trips a save through SaveManager', async () => {
    const adapter = new MemorySaveAdapter();
    const manager = new SaveManager(adapter);
    const state = createInitialGameState(1_000_000);
    state.currency = 777;

    const rev = await manager.saveGame(state, 1_000_500);
    expect(rev).toBe(1);

    const loaded = await manager.loadGame();
    expect(loaded).not.toBeNull();
    expect(loaded?.state.currency).toBe(777);
    expect(loaded?.revision).toBe(1);
  });

  it('recovers from corrupt primary save using newest valid rolling backup', async () => {
    const adapter = new MemorySaveAdapter();
    const manager = new SaveManager(adapter);

    const s1 = createInitialGameState(1_000);
    s1.currency = 500;
    await manager.saveGame(s1, 1_000);

    const s2 = createInitialGameState(2_000);
    s2.currency = 900;
    await manager.saveGame(s2, 2_000);

    // Corrupt primary save
    adapter.store.set('guest_primary', { broken: true });

    const recovered = await manager.loadGame();
    expect(recovered).not.toBeNull();
    expect(recovered?.state.currency).toBe(500);
    expect(recovered?.revision).toBe(1);
  });

  it('rejects invalid save payloads before writing', () => {
    const res = parseAndMigrateSave({ schemaVersion: 1, state: 'bad' });
    expect(res.ok).toBe(false);
  });
});
