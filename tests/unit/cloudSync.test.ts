import { describe, expect, it } from 'vitest';
import { createSavePayload, type SavePayload } from '@/persistence/migrations/saveSchema';
import { CloudSync } from '@/persistence/supabase/cloudSync';
import { createInitialGameState } from '@/domain/world/starterWorld';

const save = (at: number) => createSavePayload(createInitialGameState(), 1, at);

function world(user: string | null = 'u1') {
  let online: SavePayload | null = null;
  const marks = new Map<string, string>();
  const adapter = {
    isConfigured: () => true,
    getSessionUserId: async () => user,
    fetchCloudSave: async () => online && { save_data: online, schema_version: online.schemaVersion, revision: online.revision, updated_at: '' },
    uploadCloudSave: async (_: string, payload: SavePayload) => ((online = payload), { ok: true }),
  };
  const browser = () => {
    marks.clear();
    return new CloudSync(adapter, { getItem: (k) => marks.get(k) ?? null, setItem: (k, v) => void marks.set(k, v) });
  };
  return { browser, online: () => online };
}

describe('online save', () => {
  it('leaves a guest in the browser', async () => {
    const w = world(null);
    expect((await w.browser().run(save(1))).kind).toBe('guest');
    expect(w.online()).toBeNull();
  });

  it('uploads and keeps uploading, and hands a new browser the account town', async () => {
    const w = world();
    const first = w.browser();
    await first.run(save(100));
    await first.run(save(200));
    expect(w.online()!.savedAt).toBe(200);
    expect((await w.browser().run(null)).kind).toBe('download');
  });

  it('asks before either town is written over', async () => {
    const w = world();
    await w.browser().run(save(100));
    const other = w.browser();
    expect((await other.run(save(300))).kind).toBe('conflict');
    expect(w.online()!.savedAt).toBe(100);
    await other.run(save(300), true);
    expect(w.online()!.savedAt).toBe(300);
  });
});
