/** The device notes what the player does and takes the server's town (ADR-0006). */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { handleSync, type SyncRequest, type TownRow } from '@/application/serverTown';
import { TownSync } from '@/application/townSync';
import { createInitialGameState } from '@/domain/world/starterWorld';
import { createSavePayload } from '@/persistence/migrations/saveSchema';

function setup(server = { row: null as TownRow | null, online: true, loseReply: false }, kept = new Map<string, string>()) {
  const controller = new GameController(createInitialGameState(Date.now()));
  const notes: string[] = [];
  const sync = new TownSync({
    controller,
    mode: 'apply',
    userId: () => 'me',
    store: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v) },
    save: () => createSavePayload(controller.getState(), 1, Date.now()),
    notify: (code) => notes.push(code),
    send: async (request: SyncRequest) => {
      if (!server.online) return null;
      const done = handleSync(server.row, structuredClone(request), Date.now());
      server.row = done.row ?? server.row;
      if (server.loseReply) return ((server.loseReply = false), null);
      return structuredClone(done.reply);
    },
  });
  sync.start();
  const build = () => {
    for (let x = 0; x < 40; x++)
      for (let y = 0; y < 40; y++)
        if (controller.dispatch({ type: 'PLACE_BUILDING', definitionId: 'sawah', originX: x, originY: y, timestampMs: Date.now() }).ok) return;
  };
  return { controller, server, notes, sync, build };
}

describe('syncing with the server town', () => {
  it('keeps actions while offline and sends them later', async () => {
    const { controller, server, sync, build } = setup();
    await sync.flush();
    server.online = false;
    build();
    await sync.flush();
    server.online = true;
    await sync.flush();
    expect(server.row!.town.world.buildings).toHaveLength(1);
    expect(controller.getState().world.buildings).toHaveLength(1);
  });

  it('loses and doubles nothing when the answer never arrives', async () => {
    const { controller, server, notes, sync, build } = setup();
    await sync.flush();
    build();
    server.loseReply = true;
    await sync.flush(); // applied by the server, never heard of here
    build();
    await sync.flush();
    expect(server.row!.town.world.buildings).toHaveLength(2);
    expect(controller.getState().world.buildings).toHaveLength(2);
    expect(notes).toEqual([]);
  });

  it('undoes an edit made on the device', async () => {
    const { controller, sync } = setup();
    await sync.flush();
    const honest = controller.getState().currency;
    controller.state = { ...controller.getState(), currency: 999_999 };
    await sync.flush();
    expect(controller.getState().currency).toBe(honest);
  });

  it('lets one device play at a time: the newest one, until the other asks for it back', async () => {
    const first = setup();
    await first.sync.flush();
    const second = setup(first.server);
    await second.sync.flush(); // signing in here takes over
    first.build();
    await first.sync.flush();
    expect(first.notes).toEqual(['PLAYING_ELSEWHERE']);
    expect(first.server.row!.town.world.buildings).toHaveLength(0);

    second.build();
    await second.sync.flush();
    expect(second.notes).toEqual([]);
    expect(second.server.row!.town.world.buildings).toHaveLength(1);
  });

  it('takes the server town, and says so, when another device got there first', async () => {
    const first = setup();
    await first.sync.flush();
    first.server.row = { ...first.server.row!, revision: 9, device: 'another' };
    const { controller, notes, sync, build } = setup(first.server); // the game opened again, never synced
    build();
    await sync.flush();
    expect(controller.getState().world.buildings).toHaveLength(0);
    expect(notes).toEqual(['TOWN_REPLACED']);
  });
});
