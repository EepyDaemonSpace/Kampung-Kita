/** Keeps a signed-in player's town online. Guests are left alone: their town stays in the browser. */
import type { SavePayload } from '@/persistence/migrations/saveSchema';
import { classifyCloudConflict, type CloudSaveAdapter } from './cloudSaveAdapter';

export type SyncResult =
  | { kind: 'off' | 'guest' | 'synced' | 'error' }
  /** The account's town should replace this browser's, which has nothing of its own to lose. */
  | { kind: 'download'; cloud: SavePayload }
  /** Both have moved on: only the player can say which to keep. */
  | { kind: 'conflict'; cloud: SavePayload };

/** What this browser last saw online: whose town, and from when. */
interface Marker {
  user: string;
  savedAt: number;
}

const KEY = 'kk_cloud_marker';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

export class CloudSync {
  constructor(
    private adapter: Pick<CloudSaveAdapter, 'isConfigured' | 'getSessionUserId' | 'fetchCloudSave' | 'uploadCloudSave'>,
    private store: Store | null = typeof localStorage === 'undefined' ? null : localStorage,
  ) {}

  private marker(user: string): number | null {
    try {
      const m = JSON.parse(this.store?.getItem(KEY) ?? 'null') as Marker | null;
      return m?.user === user ? m.savedAt : null;
    } catch {
      return null;
    }
  }

  private remember(user: string, savedAt: number): void {
    try {
      this.store?.setItem(KEY, JSON.stringify({ user, savedAt }));
    } catch {
      // without storage the next visit just asks which town to keep
    }
  }

  /** `local` is null on a browser with no saved town. `keepLocal` is the player's answer to a conflict. */
  async run(local: SavePayload | null, keepLocal = false): Promise<SyncResult> {
    if (!this.adapter.isConfigured()) return { kind: 'off' };
    try {
      const user = await this.adapter.getSessionUserId();
      if (!user) return { kind: 'guest' };
      const record = await this.adapter.fetchCloudSave(user);
      const { status, cloudPayload: cloud } = classifyCloudConflict(local ?? ({ revision: 0, savedAt: 0 } as SavePayload), record);
      // a save this version cannot read is never written over
      if (status === 'INCOMPATIBLE_SCHEMA' || status === 'INVALID_CLOUD_PAYLOAD') return { kind: 'error' };
      const seen = this.marker(user);
      if (cloud && !keepLocal) {
        if (!local) return { kind: 'download', cloud };
        if (cloud.savedAt === local.savedAt) {
          this.remember(user, cloud.savedAt);
          return { kind: 'synced' };
        }
        // changed online since this browser last saw it
        if (seen !== cloud.savedAt) return seen === local.savedAt ? { kind: 'download', cloud } : { kind: 'conflict', cloud };
      }
      if (!local) return { kind: 'synced' };
      // shortcut: two devices uploading in the same moment, the later one wins; add a revision check in SQL if that happens
      const up = await this.adapter.uploadCloudSave(user, local);
      if (!up.ok) return { kind: 'error' };
      this.remember(user, local.savedAt);
      return { kind: 'synced' };
    } catch {
      return { kind: 'error' };
    }
  }

  /** The player took the online town. */
  async accept(cloud: SavePayload): Promise<void> {
    const user = await this.adapter.getSessionUserId();
    if (user) this.remember(user, cloud.savedAt);
  }
}
