import { describe, expect, it } from 'vitest';
import { acquireSaveLock } from '@/persistence/save-lock';

describe('one active tab', () => {
  it('gives the save to the first asker and refuses the next', async () => {
    expect(await acquireSaveLock('test_lock')).toBe(true);
    expect(await acquireSaveLock('test_lock')).toBe(false);
  });
});
