/**
 * A playtest log kept only on this device (implementation plan v4, task 85): when levels were
 * reached and which screens were opened. Nothing is sent anywhere; the player can export the file.
 */
export interface PlayEntry {
  at: number;
  kind: 'session' | 'level' | 'screen';
  value: string | number;
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

export const PLAYLOG_LIMIT = 2000;
const KEY = 'kk_playlog';

export class Playlog {
  private list: PlayEntry[] = [];

  constructor(private readonly store: Store | null) {
    try {
      const saved: unknown = JSON.parse(store?.getItem(KEY) ?? '[]');
      if (Array.isArray(saved)) this.list = saved as PlayEntry[];
    } catch {
      // a damaged log starts over
    }
  }

  add(kind: PlayEntry['kind'], value: PlayEntry['value'], at = Date.now()): void {
    this.list = [...this.list, { at, kind, value }].slice(-PLAYLOG_LIMIT);
    try {
      this.store?.setItem(KEY, JSON.stringify(this.list));
    } catch {
      // a full or blocked store only means the log is not kept
    }
  }

  entries(): PlayEntry[] {
    return this.list;
  }
}

const browserStore = (): Store | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

export const playlog = new Playlog(browserStore());

/** Hands the player the log as a file. */
export function downloadPlaylog(): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(playlog.entries())], { type: 'application/json' }));
  link.download = 'kampung-kita-playlog.json';
  link.click();
  URL.revokeObjectURL(link.href);
}
