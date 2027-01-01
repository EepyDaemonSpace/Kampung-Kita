import { describe, expect, it, vi } from 'vitest';
import { townState } from '../fixtures/town';
import { MemorySaveAdapter, type SaveStorageAdapter } from '@/persistence/indexeddb/idbSaveAdapter';
import { SaveManager } from '@/persistence/save-manager/saveManager';

const SECOND = 1000;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const START = 1_000 * DAY;
const town = townState(START);

/** A player's device, and when each kept save was made, counted from the start. */
function device() {
  const adapter = new MemorySaveAdapter();
  const manager = new SaveManager(adapter);
  const made = (key: string) => {
    const save = adapter.store.get(key) as { savedAt: number } | undefined;
    return save && save.savedAt - START;
  };
  return {
    adapter,
    play: (at: number) => manager.saveGame(town, START + at),
    ages: () => ['guest_primary', 'guest_backup_0', 'guest_backup_1', 'guest_backup_2'].map(made),
  };
}

describe('backups reach back in time', () => {
  it('keeps the older ones while the game saves every second', async () => {
    const d = device();
    for (let i = 0; i < 10; i++) await d.play(i * SECOND);
    expect(d.ages()).toEqual([9 * SECOND, 8 * SECOND, 0, undefined]);
  });

  it('moves the hourly one on after an hour, and keeps what it held for a day', async () => {
    const d = device();
    await d.play(0);
    await d.play(SECOND);
    await d.play(HOUR - SECOND);
    expect(d.ages()[2]).toBe(0);
    await d.play(HOUR);
    expect(d.ages()).toEqual([HOUR, HOUR - SECOND, HOUR - SECOND, 0]);

    for (let at = HOUR + 60 * SECOND; at < DAY; at += 60 * SECOND) await d.play(at);
    expect(d.ages()[3]).toBe(0);
    for (let at = DAY; at <= DAY + 2 * HOUR; at += 60 * SECOND) await d.play(at);
    const [now, , hourly, daily] = d.ages() as number[];
    expect(now - hourly).toBeLessThanOrEqual(HOUR + 60 * SECOND);
    expect(now - daily).toBeGreaterThanOrEqual(HOUR);
    expect(daily).toBeGreaterThan(0);
  });

  it('keeps the town as it was before today\'s visit', async () => {
    const d = device();
    await d.play(0);
    await d.play(SECOND);
    await d.play(DAY);
    await d.play(DAY + SECOND);
    expect(d.ages()).toEqual([DAY + SECOND, DAY, DAY, SECOND]);
  });

  it('is not stuck on a backup from a clock that ran ahead', async () => {
    const d = device();
    await d.play(10 * DAY);
    await d.play(10 * DAY + SECOND);
    await d.play(0);
    await d.play(SECOND);
    expect(d.ages()[2]).toBe(0);
    await d.play(HOUR);
    expect(d.ages()[3]).toBe(0);
  });
});

describe('a device that cannot keep the town', () => {
  const broken = (part: Partial<SaveStorageAdapter>): SaveStorageAdapter => Object.assign(new MemorySaveAdapter(), part);

  it('says so, and says when it works again', async () => {
    const tell = vi.fn();
    const adapter = broken({ save: vi.fn().mockRejectedValueOnce(new Error('full')).mockResolvedValue(undefined) });
    const manager = new SaveManager(adapter, tell);
    await expect(manager.saveGame(town)).rejects.toThrow('full');
    expect(tell).toHaveBeenLastCalledWith('save');
    await manager.saveGame(town);
    expect(tell).toHaveBeenLastCalledWith(null);
  });

  it('keeps saying the town could not be read, since saving stays off', async () => {
    const tell = vi.fn();
    const manager = new SaveManager(broken({ load: async () => Promise.reject(new Error('blocked')) }), tell);
    await expect(manager.loadGame()).rejects.toThrow('blocked');
    await manager.saveGame(town);
    expect(tell.mock.calls).toEqual([['load']]);
  });
});
