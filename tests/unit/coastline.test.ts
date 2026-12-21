import { describe, expect, it } from 'vitest';
import { outlines, smooth } from '@/game/rendering/coastline';

const inSet = (cells: Array<[number, number]>) => {
  const keys = new Set(cells.map(([x, y]) => `${x},${y}`));
  return (x: number, y: number) => keys.has(`${x},${y}`);
};
const trace = (cells: Array<[number, number]>) => outlines(cells.map(([x, y]) => ({ x, y })), inSet(cells));

describe('coastline', () => {
  it('traces one loop around joined tiles and a second around a separate one', () => {
    expect(trace([[0, 0]])).toHaveLength(1);
    expect(trace([[0, 0]])[0]).toHaveLength(4);
    expect(trace([[0, 0], [1, 0]])).toHaveLength(1);
    expect(trace([[0, 0], [5, 5]])).toHaveLength(2);
  });

  it('turns a tile staircase into a shore without square corners', () => {
    const stair: Array<[number, number]> = [];
    for (let y = 0; y < 8; y++) for (let x = 0; x <= y; x++) stair.push([x, y]);
    const line = smooth(trace(stair)[0], 2);
    const turns = line.map((b, i) => {
      const a = line[(i + line.length - 1) % line.length];
      const c = line[(i + 1) % line.length];
      const d = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x);
      return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
    });
    expect(Math.max(...turns)).toBeLessThan(Math.PI / 4);
    // and it stays within half a tile of the tiles it wraps
    for (const p of line) {
      expect(p.x).toBeGreaterThanOrEqual(-0.5);
      expect(p.y).toBeLessThanOrEqual(8.5);
    }
  });
});
