import { describe, expect, it } from 'vitest';
import { townCentre } from '@/shared/math/cameraBounds';

const at = (originX: number, originY: number, width = 2, height = 2) => ({ originX, originY, footprint: { width, height } });

describe('home view', () => {
  it('looks at the middle of everything built', () => {
    expect(townCentre([at(0, 0), at(8, 4)])).toEqual({ x: 5, y: 3 });
  });
  it('falls back to the starting camp when nothing stands', () => {
    expect(townCentre([])).toEqual({ x: 5, y: 5 });
  });
});
