import type { GameState } from '@/domain/world/starterWorld';
import type { SaveStorageAdapter } from '@/persistence/indexeddb/idbSaveAdapter';
import { createSavePayload } from '@/persistence/migrations/saveSchema';

export class SaveManager {
  private adapter: SaveStorageAdapter;
  private revision = 0;
  /** Until the stored game has arrived, a save would replace it with a brand new town. */
  private loading = false;

  constructor(adapter: SaveStorageAdapter) {
    this.adapter = adapter;
  }

  getRevision(): number {
    return this.revision;
  }

  async saveGame(state: GameState, nowMs = Date.now()): Promise<number> {
    if (this.loading) return this.revision;
    const nextRev = this.revision + 1;
    const payload = createSavePayload(state, nextRev, nowMs);
    await this.adapter.save(payload);
    this.revision = nextRev;
    return nextRev;
  }

  /** `ready`: what else the caller waits for before it shows the town; saving stays off until then. */
  async loadGame(ready?: Promise<unknown>): Promise<{ state: GameState; savedAt: number; revision: number } | null> {
    // stays set if the load fails: better not to save than to overwrite what could not be read
    this.loading = true;
    const payload = await this.adapter.load();
    await ready;
    this.loading = false;
    if (!payload) return null;
    this.revision = payload.revision;
    return {
      state: payload.state,
      savedAt: payload.savedAt,
      revision: payload.revision,
    };
  }
}
