import {
  CURRENT_SAVE_SCHEMA_VERSION,
  parseAndMigrateSave,
  type SavePayload,
} from '@/persistence/migrations/saveSchema';

const DB_NAME = 'kampung_kita_db';
const DB_VERSION = 1;
const STORE_NAME = 'saves';
const PRIMARY_KEY = 'guest_primary';
/** The save before this one, then one that moves on every hour, then one that moves on every day. */
const BACKUP_KEYS = ['guest_backup_0', 'guest_backup_1', 'guest_backup_2'] as const;
/** The last save from before the current schema. Never rotated, so a bad conversion can be undone. */
const PRE_UPGRADE_KEY = `guest_pre_v${CURRENT_SAVE_SCHEMA_VERSION}`;

const isOlder = (save: unknown): boolean =>
  ((save as { schemaVersion?: number } | null)?.schemaVersion ?? CURRENT_SAVE_SCHEMA_VERSION) <
  CURRENT_SAVE_SCHEMA_VERSION;

const HOUR_MS = 3_600_000;

/** Whether a backup may be replaced: it is missing, old enough, or from a clock that ran ahead. */
function isDue(backup: unknown, ageMs: number, now: number): boolean {
  const at = (backup as { savedAt?: unknown } | null)?.savedAt;
  return typeof at !== 'number' || at > now || now - at >= ageMs;
}

/** What to write for a new save. The older backups wait their turn: the game saves every second. */
function rotate(payload: SavePayload, previous: unknown, hourly: unknown, daily: unknown): Array<{ key: string; value: unknown }> {
  const writes: Array<{ key: string; value: unknown }> = [{ key: PRIMARY_KEY, value: payload }];
  if (!previous) return writes;
  if (isOlder(previous)) writes.push({ key: PRE_UPGRADE_KEY, value: previous });
  writes.push({ key: BACKUP_KEYS[0], value: previous });
  if (isDue(hourly, HOUR_MS, payload.savedAt)) {
    writes.push({ key: BACKUP_KEYS[1], value: previous });
    if (hourly && isDue(daily, 24 * HOUR_MS, payload.savedAt)) writes.push({ key: BACKUP_KEYS[2], value: hourly });
  }
  return writes;
}

export interface SaveStorageAdapter {
  save(payload: SavePayload): Promise<void>;
  load(): Promise<SavePayload | null>;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idbGet(db: IDBDatabase, key: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
}

function idbPutMany(
  db: IDBDatabase,
  entries: Array<{ key: string; value: unknown }>,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    for (const entry of entries) {
      store.put(entry.value, entry.key);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    // a full disk shows up here, when the writes are kept, and never as an error
    tx.onabort = () => reject(tx.error ?? new Error('The save was not kept'));
  });
}

export class IndexedDbSaveAdapter implements SaveStorageAdapter {
  async save(payload: SavePayload): Promise<void> {
    const validated = parseAndMigrateSave(payload);
    if (!validated.ok) {
      throw new Error(`Refusing to write invalid save: ${validated.error}`);
    }

    const db = await openDb();
    try {
      const previous = await idbGet(db, PRIMARY_KEY);
      const hourly = await idbGet(db, BACKUP_KEYS[1]);
      const daily = await idbGet(db, BACKUP_KEYS[2]);
      await idbPutMany(db, rotate(validated.payload, previous, hourly, daily));
    } finally {
      db.close();
    }
  }

  async load(): Promise<SavePayload | null> {
    const db = await openDb();
    try {
      const keys = [PRIMARY_KEY, ...BACKUP_KEYS];
      for (const key of keys) {
        const raw = await idbGet(db, key);
        if (!raw) continue;
        const parsed = parseAndMigrateSave(raw);
        if (parsed.ok) {
          return parsed.payload;
        }
      }
      return null;
    } finally {
      db.close();
    }
  }
}

/**
 * In-memory adapter with the same backups, for unit tests.
 */
export class MemorySaveAdapter implements SaveStorageAdapter {
  readonly store = new Map<string, unknown>();

  async save(payload: SavePayload): Promise<void> {
    const validated = parseAndMigrateSave(payload);
    if (!validated.ok) {
      throw new Error(`Refusing to write invalid save: ${validated.error}`);
    }
    const [previous, hourly, daily] = [PRIMARY_KEY, BACKUP_KEYS[1], BACKUP_KEYS[2]].map((key) => this.store.get(key));
    for (const { key, value } of rotate(validated.payload, previous, hourly, daily)) this.store.set(key, value);
  }

  async load(): Promise<SavePayload | null> {
    for (const key of [PRIMARY_KEY, ...BACKUP_KEYS]) {
      const raw = this.store.get(key);
      if (!raw) continue;
      const parsed = parseAndMigrateSave(raw);
      if (parsed.ok) return parsed.payload;
    }
    return null;
  }
}
