import { describe, expect, it } from 'vitest';
import { SWING_MS, swingFrame } from '@/game/rendering/swing';

describe('axe swing', () => {
  it('has two poses: axe up, then axe in the wood', () => {
    expect([0, 449, 450, SWING_MS - 1, SWING_MS].map(swingFrame)).toEqual([0, 0, 1, 1, 0]);
  });
});
