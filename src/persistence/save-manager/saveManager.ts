import type { GameState } from '@/domain/world/starterWorld';
import type { SaveStorageAdapter } from '@/persistence/indexeddb/idbSaveAdapter';
import { createSavePayload } from '@/persistence/migrations/saveSchema';

/** Why the town is not being kept on this device: a save failed, or the stored town could not be read. */
export type SaveProblem = 'save' | 'load';

export class SaveManager {
  private adapter: SaveStorageAdapter;
  private revision = 0;
  /** Until the stored game has arrived, a save would replace it with a brand new town. */
  private loading = false;

  /** `tell` hears of every failure, and null once a save works. */
  constructor(adapter: SaveStorageAdapter, private tell: (problem: SaveProblem | null) => void = () => undefined) {
    this.adapter = adapter;
  }

  getRevision(): number {
    return this.revision;
  }

  async saveGame(state: GameState, nowMs = Date.now()): Promise<number> {
    if (this.loading) return this.revision;
    const nextRev = this.revision + 1;
    try {
      await this.adapter.save(createSavePayload(state, nextRev, nowMs));
    } catch (error) {
      this.tell('save');
      throw error;
    }
    this.tell(null);
    this.revision = nextRev;
    return nextRev;
  }

  /** `ready`: what else the caller waits for before it shows the town; saving stays off until then. */
  async loadGame(ready?: Promise<unknown>): Promise<{ state: GameState; savedAt: number; revision: number } | null> {
    // stays set if the load fails: better not to save than to overwrite what could not be read
    this.loading = true;
    const payload = await this.adapter.load().catch((error: unknown) => {
      this.tell('load');
      throw error;
    });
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
