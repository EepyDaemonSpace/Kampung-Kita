/**
 * The background river's shape and picture: one smooth line down from the waterfall's pool, its banks rounding
 * out of the pool's rim. Everything is worked out by height on screen, so two paintings of it always agree.
 */
import { noise } from './islandShape';

export interface Point {
  x: number;
  y: number;
}

/** Half the water's width across the flow. */
const HALF = 24;
/** How much wider the mouth is where it meets the pool, and how far down it takes to narrow. */
const [FLARE, FLARE_LONG] = [24, 34];
/** The waterfall picture's own rim and greens. */
const [RIM, EARTH, FOAM, WATER, MID, DEEP] = ['#602500', '#b9773a', '#6ff0c4', '#19cc98', '#10c090', '#0ab287'];

export interface River {
  /** The height at which the pool's rim is, where the banks begin. */
  rim: number;
  /** The last height of the course. */
  end: number;
  /** The middle of the water at a height. */
  middle(y: number): number;
  /** Half the water's width at a height, measured level across the screen. */
  half(y: number): number;
}

/** A smooth river through the course points, which must run steadily downwards. */
export function river(course: Point[], rim: number): River {
  const line: Point[] = [];
  for (let i = 0; i < course.length - 1; i++) {
    const [a, b, c, d] = [course[Math.max(0, i - 1)], course[i], course[i + 1], course[Math.min(course.length - 1, i + 2)]];
    for (let step = 0; step < 10; step++) {
      const t = step / 10;
      const at = (p: number, q: number, r: number, s: number) =>
        0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t * t * t);
      line.push({ x: at(a.x, b.x, c.x, d.x), y: at(a.y, b.y, c.y, d.y) });
    }
  }
  line.push(course[course.length - 1]);
  const segment = (y: number) => {
    let i = 0;
    while (i < line.length - 2 && line[i + 1].y < y) i++;
    return [line[i], line[i + 1]] as const;
  };
  const middle = (y: number) => {
    const [a, b] = segment(y);
    return a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y || 1);
  };
  const half = (y: number) => {
    const [a, b] = segment(y);
    // a slanting river is wider measured level than measured across its flow
    const slant = Math.hypot(b.x - a.x, b.y - a.y) / Math.abs(b.y - a.y || 1);
    const t = Math.min(1, Math.max(0, (y - rim) / FLARE_LONG));
    // a quarter round: level where it leaves the rim, then running on with the bank
    return HALF * Math.min(slant, 1.5) + FLARE * (1 - Math.sqrt(t * (2 - t)));
  };
  return { rim, end: course[course.length - 1].y, middle, half };
}

/** Paints the water and banks between two heights; above the rim the water alone fades into the pool. */
export function paintRiver(g: CanvasRenderingContext2D, shape: River, from: number, to: number): void {
  const heights: number[] = [];
  // finer by the rim, where the banks turn fastest
  for (let y = Math.max(from, shape.rim); y < to; y += y < shape.rim + FLARE_LONG ? 1.5 : 7) heights.push(y);
  heights.push(to);
  const edge = (side: -1 | 1, inset: number): Point[] => heights.map((y) => ({ x: shape.middle(y) + side * (shape.half(y) - inset), y }));
  const trace = (points: Point[]) => points.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
  const fill = (inset: number, colour: string) => {
    g.beginPath();
    trace([...edge(-1, inset), ...edge(1, inset).reverse()]);
    g.fillStyle = colour;
    g.fill();
  };
  const stroke = (side: -1 | 1, inset: number, wide: number, colour: string) => {
    g.beginPath();
    trace(edge(side, inset));
    g.lineWidth = wide;
    g.strokeStyle = colour;
    g.stroke();
  };

  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (from < shape.rim) {
    const wide = shape.half(shape.rim);
    const x = shape.middle(shape.rim);
    const fade = g.createLinearGradient(0, from, 0, shape.rim);
    fade.addColorStop(0, `${WATER}00`);
    fade.addColorStop(0.85, WATER);
    g.beginPath();
    g.moveTo(x - wide, shape.rim + 1);
    g.quadraticCurveTo(x, from - 6, x + wide, shape.rim + 1);
    g.fillStyle = fade;
    g.fill();
  }
  fill(0, WATER);
  fill(9, MID);
  fill(17, DEEP);
  // short curved waves, the same as lie on the pool
  g.lineWidth = 2;
  g.strokeStyle = FOAM;
  for (let y = Math.ceil(shape.rim / 19) * 19; y < to; y += 19) {
    if (y < from - 19) continue;
    const wide = 5 + noise(y, 1, 131) * 8;
    const x = shape.middle(y) + (noise(y, 2, 131) - 0.5) * shape.half(y);
    g.beginPath();
    g.moveTo(x - wide, y - 2);
    g.quadraticCurveTo(x, y + 4, x + wide, y - 2);
    g.stroke();
  }
  for (const side of [-1, 1] as const) {
    stroke(side, 2.5, 3, FOAM);
    stroke(side, -2, 6, EARTH);
    stroke(side, -7, 6, RIM);
  }
  g.restore();
}
