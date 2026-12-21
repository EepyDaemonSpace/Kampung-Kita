import { describe, expect, it } from 'vitest';
import { formatTime } from '@/shared/formatTime';

describe('formatTime', () => {
  it('reads as minutes and seconds, then hours', () => {
    expect(formatTime(9_200)).toBe('0:10');
    expect(formatTime(125_000)).toBe('2:05');
    expect(formatTime(4 * 3_600_000 + 61_000)).toBe('4:01:01');
    expect(formatTime(-5)).toBe('0:00');
  });
});
