import { describe, expect, it } from 'vitest';
import { texturePoint } from '@/shared/math/hit';

const sprite = { x: 100, y: 100, displayWidth: 40, displayHeight: 40, originX: 0.5, originY: 1, flipX: false, frame: { width: 80, height: 80 } };

describe('tapping a drawn building', () => {
  it('finds the picture pixel under the finger', () => {
    expect(texturePoint({ x: 80, y: 60 }, sprite)).toEqual({ x: 0, y: 0 });
    expect(texturePoint({ x: 90, y: 80 }, sprite)).toEqual({ x: 20, y: 40 });
    expect(texturePoint({ x: 90, y: 80 }, { ...sprite, flipX: true })).toEqual({ x: 59, y: 40 });
  });

  it('is nothing outside the picture', () => {
    expect([texturePoint({ x: 79, y: 80 }, sprite), texturePoint({ x: 100, y: 101 }, sprite)]).toEqual([null, null]);
  });
});
