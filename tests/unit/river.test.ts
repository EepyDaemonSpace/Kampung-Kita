import { describe, expect, it } from 'vitest';
import { river } from '../../src/game/rendering/river';

const shape = river([{ x: 0, y: 0 }, { x: -5, y: 25 }, { x: -50, y: 100 }, { x: -52, y: 176 }], 20);

describe('the background river', () => {
  it('runs through its course points', () => {
    expect(shape.middle(25)).toBeCloseTo(-5);
    expect(shape.middle(100)).toBeCloseTo(-50);
  });

  it('is widest at the pool rim and narrows without a jump', () => {
    expect(shape.half(shape.rim)).toBeGreaterThan(shape.half(shape.rim + 60) + 15);
    for (let y = shape.rim + 2; y < shape.end; y++) expect(Math.abs(shape.half(y + 1) - shape.half(y))).toBeLessThan(5);
  });
});
