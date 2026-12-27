/** The server keeps the real town (ADR-0006): honest play matches, forged play is refused. */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { cappedKepeng, handleSync, isSent, replay, RULES_VERSION, type Logged, type TownRow } from '@/application/serverTown';
import { ECONOMY } from '@/data/balance/economy';
import { createInitialGameState } from '@/domain/world/starterWorld';
import { createSavePayload } from '@/persistence/migrations/saveSchema';
import { dayKey } from '@/domain/pasar/pasar';
import { useZone } from '@/shared/calendar';

const T0 = Date.UTC(2026, 2, 10, 12);
/** A new town with one field already built. */
const start = () => {
  const c = new GameController(createInitialGameState(T0));
  for (let x = 0; x < 40 && !c.getState().world.buildings.length; x++)
    for (let y = 0; y < 40; y++) if (c.dispatch({ type: 'PLACE_BUILDING', definitionId: 'sawah', originX: x, originY: y, timestampMs: T0 }).ok) break;
  c.dispatch({ type: 'ADVANCE_TIME', nowMs: T0 });
  return c.getState() as TownRow['town'];
};
const row = (patch: Partial<TownRow> = {}): TownRow => ({ town: start(), revision: 1, at: T0, zone: 420, undo: null, device: null, seq: 0, ...patch });
const request = (log: Logged[], patch = {}) => ({ rules: RULES_VERSION, revision: 1, zone: 420, log, ...patch });

/** Plays on a device and records what the player did. */
function play() {
  const device = new GameController(start());
  const log: Logged[] = [];
  let now = T0;
  device.onPlayerCommand((command, result) => result.ok && isSent(command) && log.push({ command, at: now }));
  return { device, log, at: (ms: number) => ((now = ms), device.dispatch({ type: 'ADVANCE_TIME', nowMs: ms })) };
}

describe('replaying a player', () => {
  it('reaches the same town as the device did', () => {
    const { device, log, at } = play();
    const field = device.getState().world.buildings.find((b) => b.definitionId === 'sawah')!;
    at(T0 + 1000);
    expect(device.dispatch({ type: 'PLANT_CROP', buildingInstanceId: field.instanceId, cropId: 'padi', timestampMs: T0 + 1000 }).ok).toBe(true);
    at(T0 + 3_600_000);
    expect(device.dispatch({ type: 'HARVEST_CROP', buildingInstanceId: field.instanceId }).ok).toBe(true);
    const done = replay(row(), log, T0 + 3_600_000);
    expect(done.refused).toBe(0);
    expect(done.row.town.inventory).toEqual(device.getState().inventory);
    expect(done.row.town.currency).toBe(device.getState().currency);
    expect(done.row.town.xp).toBe(device.getState().xp);
  });

  it('does not let a claimed future finish a timer early', () => {
    const field = start().world.buildings.find((b) => b.definitionId === 'sawah')!;
    const done = replay(row(), [
      { command: { type: 'PLANT_CROP', buildingInstanceId: field.instanceId, cropId: 'padi', timestampMs: 0 }, at: T0 },
      { command: { type: 'HARVEST_CROP', buildingInstanceId: field.instanceId }, at: T0 + 86_400_000 },
    ], T0 + 1000);
    expect(done.refused).toBe(1);
  });

  it('refuses the server-only commands, negative counts and prototype names', () => {
    const forged = [
      { type: 'TOP_UP', pack: 0 },
      { type: 'HYDRATE_STATE', state: { ...start(), currency: 999999 } },
      { type: 'ADVANCE_TIME', nowMs: T0 + 1e9 },
      { type: 'SELL_ITEM', itemId: 'padi', quantity: -500 },
      { type: 'SELL_ITEM', itemId: 'constructor', quantity: 1 },
      { type: 'NO_SUCH_COMMAND' },
    ].map((command) => ({ command: command as Logged['command'], at: T0 }));
    const done = replay(row(), forged, T0 + 1000);
    expect(done.refused).toBe(forged.length);
    expect(done.row.town.currency).toBe(start().currency);
    expect(done.row.town.inventory).toEqual(start().inventory);
  });
});

describe('a sync request', () => {
  it('takes the first save once, capping its Kepeng by level', () => {
    const edited = { ...start(), kepeng: 1_000_000, currency: 5000 };
    const { reply } = handleSync(null, request([], { save: createSavePayload(edited, 1, T0) }), T0);
    expect(reply).toMatchObject({ status: 'ok', revision: 1 });
    if (reply.status !== 'ok') return;
    expect(reply.town.kepeng).toBe(ECONOMY.firstUpload.base + ECONOMY.firstUpload.perLevel * edited.level);
    expect(reply.town.currency).toBe(5000);
    expect(cappedKepeng({ ...edited, kepeng: 3 })).toBe(3);
  });

  it('drops the contest points a first save brings, so an edited file cannot top the board', () => {
    const edited = { ...start(), league: { week: 2930, tier: 1, points: 999_999 } };
    const { reply } = handleSync(null, request([], { save: createSavePayload(edited, 1, T0) }), T0);
    expect(reply.status === 'ok' && reply.town.league).toEqual({ week: 2930, tier: 1, points: 0 });
  });

  it('asks for a save, refuses old rules and answers a stale device with the real town', () => {
    expect(handleSync(null, request([]), T0).reply.status).toBe('need_save');
    expect(handleSync(row(), request([], { rules: 'old' }), T0).reply.status).toBe('outdated');
    const stale = handleSync(row({ revision: 4 }), request([]), T0);
    expect(stale.reply).toMatchObject({ status: 'stale', revision: 4 });
    expect(stale.row).toMatchObject({ revision: 4, town: row().town }); // claimed, not changed
  });

  it('reckons days in the player\'s zone, not the server\'s', () => {
    const lateEvening = Date.UTC(2026, 2, 10, 20); // already 11 March in Jakarta
    useZone(420);
    expect(dayKey(lateEvening)).toBe(20260311);
    useZone(0);
    expect(dayKey(lateEvening)).toBe(20260310);
    useZone(null);
  });
});

describe('a guest with a server account', () => {
  it('earns no Kepeng from the replay either', () => {
    const rich = { ...start(), xp: 100_000, kepeng: 7 };
    const log: Logged[] = [{ command: { type: 'PLANT_CROP', buildingInstanceId: rich.world.buildings[0].instanceId, cropId: 'padi', timestampMs: T0 }, at: T0 }];
    const done = handleSync(row({ town: rich }), request(log), T0 + 3_600_000, { guest: true, fresh: false });
    const grown = replay(row({ town: rich }), [...log, { command: { type: 'HARVEST_CROP', buildingInstanceId: rich.world.buildings[0].instanceId }, at: T0 + 3_600_000 }], T0 + 3_600_000, true);
    expect(done.reply.status).toBe('ok');
    expect(grown.row.town.level).toBeGreaterThan(rich.level);
    expect(grown.row.town.kepeng).toBe(7);
  });

  it('starts from a new town when the account is too new to bring one, whatever it sends', () => {
    const edited = { ...start(), currency: 999_999, level: 30 };
    const { reply } = handleSync(null, request([], { save: createSavePayload(edited, 1, T0) }), T0, { guest: true, fresh: true });
    expect(reply.status).toBe('ok');
    if (reply.status !== 'ok') return;
    expect(reply.town.currency).toBe(ECONOMY.start.koin);
    expect(reply.town.level).toBe(ECONOMY.start.level);
    expect(handleSync(null, request([]), T0, { guest: true, fresh: true }).reply.status).toBe('ok');
  });
});
