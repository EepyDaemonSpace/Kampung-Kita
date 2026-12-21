import { describe, expect, it } from 'vitest';
import { Playlog, PLAYLOG_LIMIT } from '@/persistence/playlog';

const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};

describe('playtest log', () => {
  it('keeps what happened across a reload, newest last, and never grows without end', () => {
    const store = memory();
    const log = new Playlog(store);
    log.add('level', 2, 1000);
    log.add('screen', 'orders', 2000);
    expect(new Playlog(store).entries()).toEqual([
      { at: 1000, kind: 'level', value: 2 },
      { at: 2000, kind: 'screen', value: 'orders' },
    ]);
    for (let i = 0; i < PLAYLOG_LIMIT + 5; i++) log.add('level', i, i);
    expect(log.entries()).toHaveLength(PLAYLOG_LIMIT);
    expect(log.entries().at(-1)!.value).toBe(PLAYLOG_LIMIT + 4);
  });

  it('works without storage and ignores a damaged one', () => {
    expect(() => new Playlog(null).add('session', 'start', 1)).not.toThrow();
    const broken = { getItem: () => '{oops', setItem: () => { throw new Error('full'); } };
    const log = new Playlog(broken);
    log.add('session', 'start', 1);
    expect(log.entries()).toHaveLength(1);
  });
});
