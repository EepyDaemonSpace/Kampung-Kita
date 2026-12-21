import {
  CURRENT_SAVE_SCHEMA_VERSION,
  parseAndMigrateSave,
  type SavePayload,
} from '@/persistence/migrations/saveSchema';

const DB_NAME = 'kampung_kita_db';
const DB_VERSION = 1;
const STORE_NAME = 'saves';
const PRIMARY_KEY = 'guest_primary';
const BACKUP_KEYS = ['guest_backup_0', 'guest_backup_1', 'guest_backup_2'] as const;
/** The last save from before the current schema. Never rotated, so a bad conversion can be undone. */
const PRE_UPGRADE_KEY = `guest_pre_v${CURRENT_SAVE_SCHEMA_VERSION}`;

const isOlder = (save: unknown): boolean =>
  ((save as { schemaVersion?: number } | null)?.schemaVersion ?? CURRENT_SAVE_SCHEMA_VERSION) <
  CURRENT_SAVE_SCHEMA_VERSION;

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
      const existingPrimary = await idbGet(db, PRIMARY_KEY);
      const b0 = await idbGet(db, BACKUP_KEYS[0]);
      const b1 = await idbGet(db, BACKUP_KEYS[1]);

      const writes: Array<{ key: string; value: unknown }> = [
        { key: PRIMARY_KEY, value: validated.payload },
      ];
      if (isOlder(existingPrimary)) {
        writes.push({ key: PRE_UPGRADE_KEY, value: existingPrimary });
      }
      if (existingPrimary) {
        writes.push({ key: BACKUP_KEYS[0], value: existingPrimary });
      }
      if (b0) {
        writes.push({ key: BACKUP_KEYS[1], value: b0 });
      }
      if (b1) {
        writes.push({ key: BACKUP_KEYS[2], value: b1 });
      }
      await idbPutMany(db, writes);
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
 * In-memory adapter implementing identical 3-backup rotation for unit tests.
 */
export class MemorySaveAdapter implements SaveStorageAdapter {
  readonly store = new Map<string, unknown>();

  async save(payload: SavePayload): Promise<void> {
    const validated = parseAndMigrateSave(payload);
    if (!validated.ok) {
      throw new Error(`Refusing to write invalid save: ${validated.error}`);
    }
    const existingPrimary = this.store.get(PRIMARY_KEY);
    const b0 = this.store.get(BACKUP_KEYS[0]);
    const b1 = this.store.get(BACKUP_KEYS[1]);

    if (b1) this.store.set(BACKUP_KEYS[2], b1);
    if (b0) this.store.set(BACKUP_KEYS[1], b0);
    if (isOlder(existingPrimary)) this.store.set(PRE_UPGRADE_KEY, existingPrimary);
    if (existingPrimary) this.store.set(BACKUP_KEYS[0], existingPrimary);
    this.store.set(PRIMARY_KEY, validated.payload);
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
