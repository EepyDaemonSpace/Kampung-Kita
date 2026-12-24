/** The map train follows the trip: filled, gone, then home with cargo. */
import { describe, expect, it, vi } from 'vitest';
vi.mock('phaser', () => ({}));
import { trainPhase } from '@/game/rendering/trainStation';

describe('map train', () => {
  const trip = { seq: 1, wagons: [], swapped: false };
  it('is loading until it leaves, away until it is due, then back', () => {
    expect(trainPhase(null, 0)).toBe('none');
    expect(trainPhase({ ...trip, returnsAt: null }, 0)).toBe('loading');
    expect(trainPhase({ ...trip, returnsAt: 100 }, 99)).toBe('away');
    expect(trainPhase({ ...trip, returnsAt: 100 }, 100)).toBe('back');
  });
});
