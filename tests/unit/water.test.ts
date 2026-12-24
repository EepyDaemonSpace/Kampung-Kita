/** A river tile takes its banks, and a bridge its direction and ramps, from its neighbours. */
import { describe, expect, it } from 'vitest';
import { waterShape } from '@/game/rendering/water';
import type { TerrainType } from '@/domain/world/types';

/** `~` river, `=` bridge, `#` road, `.` grass. */
const map = (rows: string[]): TerrainType[][] =>
  rows.map((row) => [...row].map((c) => (c === '~' ? 'river' : c === '=' ? 'bridge' : c === '#' ? 'road' : 'grass')));

describe('river shape', () => {
  it('has a bank only where land is beside it', () => {
    const shape = waterShape(map(['...', '~~~', '...']), 1, 1);
    expect(shape.banks).toEqual({ nw: false, ne: true, sw: true, se: false });
    expect(shape.runsOn.ne).toBe(true);
    expect(shape.bridge).toBeUndefined();
  });

  it('ramps a bridge down only at the ends that meet land', () => {
    const terrain = map(['.~~.', '#==#', '.~~.']);
    expect(waterShape(terrain, 1, 1).bridge).toEqual({ axis: 'x', rampStart: true, rampEnd: false });
    expect(waterShape(terrain, 2, 1).bridge).toEqual({ axis: 'x', rampStart: false, rampEnd: true });
    expect(waterShape(map(['.#.', '~=~', '.#.']), 1, 1).bridge?.axis).toBe('y');
  });
});
