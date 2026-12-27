/**
 * The server's side of ADR-0006: it keeps the real town and replays what the player did with the same rules. Pure, so it
 * is tested here; supabase/functions/town only reads and writes the database around it.
 */
import { GameController, type GameCommand } from '@/application/controllers/gameController';
import { ECONOMY } from '@/data/balance/economy';
import { createInitialGameState, type GameState } from '@/domain/world/starterWorld';
import { parseAndMigrateSave } from '@/persistence/migrations/saveSchema';
import { useZone } from '@/shared/calendar';

/** Change with every release that changes a rule: a device and server on different rules would disagree. */
export const RULES_VERSION = '5';

/** One thing the player did, and when the device says they did it. */
export interface Logged {
  command: GameCommand;
  at: number;
  /** Counts up on the device that did it, so one sent twice is applied once. */
  n?: number;
}

export interface TownRow {
  town: GameState;
  revision: number;
  /** The server's idea of the latest accepted moment: nothing later may claim to be earlier. */
  at: number;
  zone: number;
  /** The ten-second undo, kept between batches. */
  undo: Pick<GameController, 'removal' | 'arranged'> | null;
  /** The device that wrote last, and the number of its last action taken. */
  device: string | null;
  seq: number;
}

export interface SyncRequest {
  rules: string;
  device?: string;
  /** The first request since the game was opened here: this device becomes the one that plays. */
  open?: boolean;
  /** The server revision these actions were made on. */
  revision: number;
  zone: number;
  log: Logged[];
  /** A save to start from, sent only when the server has no town yet. */
  save?: unknown;
}

export type SyncReply =
  | { status: 'ok' | 'stale'; town: GameState; revision: number; refused: number; zone: number; now: number }
  | { status: 'outdated' | 'need_save' | 'elsewhere' | 'bad_request' };

/** Never taken from a device: time and state are the server's, and nothing is paid for yet. */
const BANNED = new Set(['ADVANCE_TIME', 'HYDRATE_STATE', 'TOP_UP']);
const SIGNED = new Set(['dx', 'dy']);

/** Whether a device should send this at all. */
export const isSent = (command: GameCommand): boolean => !BANNED.has(command.type);

/** A forged command must not mint goods with a negative count or reach into an object's prototype. */
function sane(value: unknown, key = '', depth = 0): boolean {
  if (depth > 6) return false;
  if (typeof value === 'number') return Number.isSafeInteger(value) && (value >= 0 || SIGNED.has(key));
  if (typeof value === 'string') return value.length <= 80 && !(value in Object.prototype);
  if (value === null || value === undefined || typeof value === 'boolean') return true;
  if (Array.isArray(value)) return value.length <= 1000 && value.every((v) => sane(v, key, depth + 1));
  return typeof value === 'object' && Object.entries(value).every(([k, v]) => !(k in Object.prototype) && sane(v, k, depth + 1));
}

/** Kepeng a first upload may bring: by level alone, since a town's age can be edited as easily as its purse. */
export function cappedKepeng(state: GameState): number {
  const { base, perLevel } = ECONOMY.firstUpload;
  const items = ECONOMY.store.items as Record<string, { price: number }>;
  const owned = state.owned.reduce((sum, id) => sum + (items[id]?.price ?? 0), 0);
  return Math.min(state.kepeng, Math.max(0, base + perLevel * state.level - owned));
}

export function replay(row: TownRow, log: Logged[], now: number, guest = false): { row: TownRow; refused: number } {
  useZone(row.zone);
  try {
    const controller = new GameController(row.town);
    controller.earnsKepeng = !guest;
    controller.removal = row.undo?.removal ?? null;
    controller.arranged = row.undo?.arranged ?? null;
    let at = row.at;
    let refused = 0;
    for (const entry of log) {
      const { command } = entry;
      if (!sane(command) || BANNED.has(command.type) || !Number.isFinite(entry.at)) {
        refused++;
        continue;
      }
      // never before what was already accepted, never ahead of the server's clock
      at = Math.min(now, Math.max(at, Math.floor(entry.at)));
      controller.dispatch({ type: 'ADVANCE_TIME', nowMs: at });
      const before = controller.state;
      try {
        const timed = 'timestampMs' in command ? { ...command, timestampMs: at } : command;
        if (!controller.dispatch(timed as GameCommand)?.ok) refused++;
      } catch {
        controller.state = before;
        refused++;
      }
    }
    controller.dispatch({ type: 'ADVANCE_TIME', nowMs: now });
    const undo = { removal: controller.removal, arranged: controller.arranged };
    return { row: { ...row, town: controller.state, revision: row.revision + 1, at: now, undo }, refused };
  } finally {
    useZone(null);
  }
}

const MAX_LOG = 2000;
const lastNumber = (log: Logged[]): number => log.reduce((max, entry) => Math.max(max, Number(entry?.n) || 0), 0);

/** What the server knows about who is asking, never taken from the request. */
export interface Who {
  /** Signed in silently, not with Google: earns no Kepeng. */
  guest: boolean;
  /** An account made too recently to bring a town of its own, so an edited save cannot be slipped in as a new one. */
  fresh: boolean;
}

/** One request against the stored row (null before the first). `row` in the answer is what to store, if anything. */
export function handleSync(row: TownRow | null, request: SyncRequest, now: number, who: Who = { guest: false, fresh: false }): { reply: SyncReply; row?: TownRow } {
  if (request?.rules !== RULES_VERSION) return { reply: { status: 'outdated' } };
  const { log, zone, revision } = request;
  if (!Array.isArray(log) || log.length > MAX_LOG || !Number.isInteger(zone) || Math.abs(zone) > 840) return { reply: { status: 'bad_request' } };

  if (!row) {
    if (who.fresh) {
      const town = createInitialGameState(now);
      const first: TownRow = { town, revision: 1, at: now, zone, undo: null, device: request.device ?? null, seq: lastNumber(log) };
      return { reply: { status: 'ok', town, revision: 1, refused: 0, zone, now }, row: first };
    }
    if (!request.save) return { reply: { status: 'need_save' } };
    const parsed = parseAndMigrateSave(request.save);
    if (!parsed.ok) return { reply: { status: 'bad_request' } };
    const saved = parsed.payload.state as unknown as GameState;
    // accepted once, as it is, but for the Kepeng cap, a clock that ran ahead and this week's contest points,
    // which other players see on the leaderboard
    const town = { ...saved, kepeng: cappedKepeng(saved), lastSimAt: Math.min(saved.lastSimAt, now), league: { ...saved.league, points: 0 } };
    // the save already holds what the log says was done
    const first: TownRow = { town, revision: 1, at: now, zone, undo: null, device: request.device ?? null, seq: lastNumber(log) };
    return { reply: { status: 'ok', town, revision: 1, refused: 0, zone, now }, row: first };
  }

  // if this device wrote last, an old revision only means our answer never reached it
  const ours = !!request.device && request.device === row.device;
  // one device at a time: the newest to open the game has it
  if (!ours && row.device && !request.open) return { reply: { status: 'elsewhere' } };
  if (revision !== row.revision && !ours) {
    const reply: SyncReply = { status: 'stale', town: row.town, revision: row.revision, refused: log.length, zone: row.zone, now };
    return { reply, row: { ...row, device: request.device ?? null, seq: lastNumber(log) } };
  }
  const fresh = ours ? log.filter((entry) => (entry.n ?? Infinity) > row.seq) : log;
  const done = replay(row, fresh, now, who.guest);
  done.row.device = request.device ?? null;
  done.row.seq = Math.max(ours ? row.seq : 0, lastNumber(log));
  return { reply: { status: 'ok', town: done.row.town, revision: done.row.revision, refused: done.refused, zone: row.zone, now }, row: done.row };
}
