/**
 * The device's side of ADR-0006: notes what the player does, sends it to the server and takes the town the server says.
 * Works offline: the notes wait in `store` until they can be sent.
 */
import { GameController, type GameCommand } from '@/application/controllers/gameController';
import { isSent, RULES_VERSION, type Logged, type SyncReply, type SyncRequest } from '@/application/serverTown';
import { useZone } from '@/shared/calendar';

interface Kept {
  userId: string;
  revision: number;
  log: Logged[];
  /** Server clock less this device's. */
  offset: number;
  device: string;
  next: number;
}

export interface TownSyncDeps {
  controller: GameController;
  /** `apply` takes the server's town; `watch` only compares it, while the old online save is still the real one. */
  mode: 'apply' | 'watch';
  /** Null when the server could not be reached. */
  send: (request: SyncRequest) => Promise<SyncReply | null>;
  store: Pick<Storage, 'getItem' | 'setItem'>;
  userId: () => string | null;
  /** The device's save, for a server that has no town yet. */
  save: () => unknown;
  notify: (code: 'TOWN_REPLACED' | 'TOWN_OUTDATED' | 'PLAYING_ELSEWHERE') => void;
}

const KEY = 'kk-town-log';
// shortcut: localStorage holds a few thousand actions; move to IndexedDB if players stay offline longer than that
const BATCH = 500;

export class TownSync {
  private busy = false;
  /** Whether the server has answered since the game was opened here. */
  private opened = false;
  /** Another device has the town; nothing more is noted or sent until the game is opened here again. */
  private paused = false;

  constructor(private deps: TownSyncDeps) {}

  private read(userId: string): Kept {
    const kept = JSON.parse(this.deps.store.getItem(KEY) ?? 'null') as Kept | null;
    return kept?.userId === userId ? kept : { userId, revision: 0, log: [], offset: 0, device: crypto.randomUUID(), next: 1 };
  }

  private write(kept: Kept): void {
    this.deps.store.setItem(KEY, JSON.stringify(kept));
  }

  /** Starts noting the player's actions; returns the way to stop. */
  start(): () => void {
    return this.deps.controller.onPlayerCommand((command: GameCommand, result) => {
      const userId = this.deps.userId();
      if (!userId || this.paused || !result?.ok || !isSent(command)) return;
      const kept = this.read(userId);
      kept.log.push({ command, at: Date.now() + kept.offset, n: kept.next++ });
      this.write(kept);
    });
  }

  async flush(): Promise<void> {
    const userId = this.deps.userId();
    if (!userId || this.busy || this.paused) return;
    this.busy = true;
    try {
      const before = this.read(userId);
      const sent = before.log.slice(0, BATCH);
      this.write(before); // so a new device id is the same one next time
      const request: SyncRequest = { rules: RULES_VERSION, device: before.device, open: !this.opened, revision: before.revision, zone: -new Date().getTimezoneOffset(), log: sent };
      let reply = await this.deps.send(request);
      if (reply?.status === 'need_save') reply = await this.deps.send({ ...request, save: this.deps.save() });
      if (!reply || this.deps.userId() !== userId) return;
      if (reply.status === 'outdated') return this.deps.notify('TOWN_OUTDATED');
      if (reply.status === 'elsewhere') {
        if (this.deps.mode === 'watch') return;
        this.paused = true;
        return this.deps.notify('PLAYING_ELSEWHERE');
      }
      if (reply.status !== 'ok' && reply.status !== 'stale') return console.warn('town sync:', reply.status);

      this.opened = true;
      // noted while waiting for the answer
      const after = this.read(userId);
      const waiting = reply.status === 'stale' ? [] : after.log.slice(sent.length);
      this.write({ ...after, revision: reply.revision, log: waiting, offset: reply.now - Date.now() });
      if (reply.refused) console.warn('town sync: actions not accepted:', reply.refused);
      if (this.deps.mode === 'watch') return this.compare(reply.town.currency, reply.town.kepeng);
      this.take(reply.town, reply.zone, waiting);
      if (reply.status === 'stale' && sent.length) this.deps.notify('TOWN_REPLACED');
    } finally {
      this.busy = false;
    }
  }

  private compare(currency: number, kepeng: number): void {
    const state = this.deps.controller.getState();
    if (state.currency !== currency || state.kepeng !== kepeng) {
      console.warn('town sync differs', { device: [state.currency, state.kepeng], server: [currency, kepeng] });
    }
  }

  /** Puts the server's town on screen, with what was done since it was asked redone on top, silently. */
  private take(town: GameController['state'], zone: number, waiting: Logged[]): void {
    const { controller } = this.deps;
    useZone(zone);
    const redo = new GameController(town);
    for (const { command, at } of waiting) {
      redo.dispatch({ type: 'ADVANCE_TIME', nowMs: at });
      redo.dispatch(command);
    }
    // the ten-second undo stays with the screen
    const { removal, arranged } = controller;
    controller.dispatch({ type: 'HYDRATE_STATE', state: redo.state });
    Object.assign(controller, { removal, arranged });
  }
}
