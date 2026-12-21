export interface Point {
  x: number;
  y: number;
}

/** The closed loops of tile edges around a set of cells, in grid coordinates. */
export function outlines(cells: Point[], has: (x: number, y: number) => boolean): Point[][] {
  const next = new Map<string, Point[]>();
  const edge = (from: Point, to: Point) => {
    const key = `${from.x},${from.y}`;
    next.set(key, [...(next.get(key) ?? []), to]);
  };
  for (const { x, y } of cells) {
    if (!has(x, y - 1)) edge({ x, y }, { x: x + 1, y });
    if (!has(x + 1, y)) edge({ x: x + 1, y }, { x: x + 1, y: y + 1 });
    if (!has(x, y + 1)) edge({ x: x + 1, y: y + 1 }, { x, y: y + 1 });
    if (!has(x - 1, y)) edge({ x, y: y + 1 }, { x, y });
  }

  const loops: Point[][] = [];
  for (const [start, ends] of next) {
    while (ends.length) {
      const [sx, sy] = start.split(',').map(Number);
      const loop: Point[] = [{ x: sx, y: sy }];
      let to = ends.pop();
      while (to && `${to.x},${to.y}` !== start) {
        loop.push(to);
        to = next.get(`${to.x},${to.y}`)?.pop();
      }
      loops.push(loop);
    }
  }
  return loops;
}

/**
 * Rounds a tile outline into a shore: the middle of each edge turns staircases into straight
 * diagonals, then corner cutting (Chaikin) rounds what is left.
 */
export function smooth(loop: Point[], passes: number): Point[] {
  const at = (a: Point, b: Point, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  let line = loop.map((p, i) => at(p, loop[(i + 1) % loop.length], 0.5));
  for (let pass = 0; pass < passes; pass++) {
    line = line.flatMap((p, i) => {
      const q = line[(i + 1) % line.length];
      return [at(p, q, 0.25), at(p, q, 0.75)];
    });
  }
  return line;
}
