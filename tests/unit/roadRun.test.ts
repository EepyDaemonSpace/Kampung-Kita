import { describe, expect, it } from 'vitest';
import { roadRun } from '@/domain/world/surfaces';
import type { TerrainType } from '@/domain/world/types';

const map = (...rows: string[]) => rows.map((r) => [...r].map((c) => (c === '#' ? 'road' : 'grass') as TerrainType));

describe('roadRun', () => {
  it('rides the run of road nearest the start point, down the map', () => {
    const run = roadRun(map('#....', '#....', '#....', '#.###'), { x: 0, y: 0 });
    expect(run).toEqual({ from: { x: 0, y: 0 }, to: { x: 0, y: 3 } });
  });

  it('finds nothing when no three road tiles line up', () => {
    expect(roadRun(map('##.', '...', '.##'), { x: 0, y: 0 })).toBeNull();
  });
});
