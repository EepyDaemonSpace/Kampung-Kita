/**
 * Only one tab may own the save: two games writing in turn would undo each other. The lock is
 * held for as long as the tab lives, so closing it frees the save for the next one.
 */
export function acquireSaveLock(name = 'kampung_kita_save'): Promise<boolean> {
  // without the Web Locks API the game behaves as before
  if (typeof navigator === 'undefined' || !navigator.locks) return Promise.resolve(true);
  return new Promise((resolve) => {
    void navigator.locks.request(name, { ifAvailable: true }, (lock) => {
      resolve(lock !== null);
      return lock ? new Promise<never>(() => undefined) : undefined;
    });
  });
}
