import { describe, expect, it } from 'vitest';
import { breakDue, mayRemind } from '@/domain/daily/healthy';
import { t } from '@/data/localization/strings';

const at = (hour: number) => ({ enabled: true, hidden: true, hour, ready: 2, seen: 0 });

describe('healthy play (GDD v4 §11)', () => {
  it('reminds only when asked to, while away, about something new', () => {
    expect(mayRemind(at(12))).toBe(true);
    expect(mayRemind({ ...at(12), enabled: false })).toBe(false);
    expect(mayRemind({ ...at(12), hidden: false })).toBe(false);
    expect(mayRemind({ ...at(12), seen: 2 })).toBe(false);
  });

  it('stays quiet from 21:00 to 07:00', () => {
    expect([20, 21, 0, 6, 7].map((h) => mayRemind(at(h)))).toEqual([true, false, false, false, true]);
  });

  it('suggests a break once, after 90 minutes of play', () => {
    expect(breakDue(89 * 60_000, false)).toBe(false);
    expect(breakDue(90 * 60_000, false)).toBe(true);
    expect(breakDue(200 * 60_000, true)).toBe(false);
  });

  it('speaks both languages', () => {
    for (const key of ['healthy.break', 'healthy.break_more', 'healthy.ready', 'settings.reminders']) {
      expect(t('id', key)).not.toBe(key);
      expect(t('en', key)).not.toBe(key);
    }
  });
});
