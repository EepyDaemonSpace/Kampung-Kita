/**
 * What the game records about visits, in our own database (migration 0006): no cookies, no name or account, only a
 * random ID per device and per session. Read it in the `analytics_summary` view.
 */
export type EventName = 'game_loaded' | 'game_started' | 'session_1min' | 'session_5min' | 'session_15min' | 'game_session_ended';

export interface GameEvent {
  event: EventName;
  session: string;
  /** Time the game has been on screen in this session. */
  seconds: number;
}

const MILESTONES: Array<[number, EventName]> = [[60, 'session_1min'], [300, 'session_5min'], [900, 'session_15min']];
/** Away longer than this, a return is a new session. */
const AWAY_MS = 30 * 60_000;

export class SessionTracker {
  private session: string;
  private playedMs = 0;
  /** When the game last came on screen; null while it is hidden. */
  private since: number | null;
  private hiddenAt = 0;
  private reached = 0;
  private playing = false;

  constructor(
    private readonly send: (event: GameEvent) => void,
    private readonly now: () => number,
    private readonly newId: () => string,
  ) {
    this.session = newId();
    this.since = now();
  }

  load(): void {
    this.record('game_loaded');
  }

  /** The player is past the start screens. */
  started(): void {
    if (this.playing) return;
    this.playing = true;
    this.record('game_started');
  }

  tick(): void {
    if (this.since === null) return;
    let next = MILESTONES[this.reached];
    while (next && this.seconds() >= next[0]) {
      this.record(next[1]);
      next = MILESTONES[++this.reached];
    }
  }

  /** Sent on every leave, since any of them may be the last; the summary takes the longest. */
  hide(): void {
    if (this.since === null) return;
    this.tick();
    this.playedMs += this.now() - this.since;
    this.since = null;
    this.hiddenAt = this.now();
    this.record('game_session_ended');
  }

  show(): void {
    if (this.since !== null) return;
    this.since = this.now();
    if (this.since - this.hiddenAt <= AWAY_MS) return;
    const wasPlaying = this.playing;
    this.session = this.newId();
    this.playedMs = this.reached = 0;
    this.playing = false;
    this.load();
    if (wasPlaying) this.started();
  }

  private seconds(): number {
    return Math.floor((this.playedMs + (this.since === null ? 0 : this.now() - this.since)) / 1000);
  }

  private record(event: EventName): void {
    this.send({ event, session: this.session, seconds: this.seconds() });
  }
}

const PLAYER_KEY = 'kk_player';
function playerId(): string {
  try {
    const kept = localStorage.getItem(PLAYER_KEY);
    if (kept) return kept;
    const made = crypto.randomUUID();
    localStorage.setItem(PLAYER_KEY, made);
    return made;
  } catch {
    return crypto.randomUUID();
  }
}

let tracker: SessionTracker | null = null;

/** Records that the player is past the start screens; does nothing where nothing is recorded. */
export const gameStarted = (): void => tracker?.started();

/** Starts recording, on the deployed site only. */
export function startEngagement(
  url = import.meta.env.VITE_SUPABASE_URL as string | undefined,
  key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined,
): void {
  const local = !location.protocol.startsWith('http') || ['localhost', '127.0.0.1'].includes(location.hostname);
  if (tracker || !import.meta.env.PROD || local || !url || !key) return;
  const player = playerId();
  tracker = new SessionTracker(
    (event) =>
      // keepalive lets the last one leave with the page; a lost event is not worth an error
      void fetch(`${url}/rest/v1/analytics_events`, {
        method: 'POST',
        keepalive: true,
        headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ ...event, player }),
      }).catch(() => undefined),
    () => Date.now(),
    () => crypto.randomUUID(),
  );
  tracker.load();
  window.setInterval(() => tracker?.tick(), 5000);
  document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? tracker?.hide() : tracker?.show()));
  window.addEventListener('pagehide', () => tracker?.hide());
}
