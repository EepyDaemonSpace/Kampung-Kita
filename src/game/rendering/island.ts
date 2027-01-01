import * as Phaser from 'phaser';
import metrics from '@/assets/gen/world/world.json';
import { gridToScreen } from '@/shared/math/isometric';
import { animateBackdrop } from './backdropFx';
import { outlines, smooth, type Point } from './coastline';
import { paintRiver, river as riverShape } from './river';
import { islandShape, noise, scenery, type CellKind, type Scenery } from './islandShape';

export const SKY_COLOR = 0x63b8f5;
const SKY_PADDING = 620;
/** How deep the land's rock edge is. */
const CLIFF = 46;
/** The island is painted in pieces: one texture for all of it would be too big for a phone. */
const CHUNK = 1024;

const urls = import.meta.glob<string>('@/assets/gen/world/*.webp', { eager: true, import: 'default' });
const sizes = metrics as Record<string, { width: number; height: number }>;

function loadArt(name: string): Promise<[string, HTMLImageElement] | null> {
  const url = Object.entries(urls).find(([path]) => path.endsWith(`/${name}.webp`))?.[1];
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve([name, image]);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

/** Things nearer the viewer cover things behind them; the far headlands stay behind the town. */
const depthOf = (x: number, y: number) => (x + y >= 0 ? 10 + x + y : -5 + (x + y) / 100);

/**
 * Paints the floating land (rock edge, grass, the river) and stands its scenery on it, in open sky.
 * The pictures load first, so it appears a moment after the scene. Returns the camera's area.
 */
export function drawIsland(
  scene: Phaser.Scene,
  width: number,
  height: number,
  still: boolean,
  onArt: () => void,
): Phaser.Geom.Rectangle {
  const shape = islandShape(width, height);
  const points = shape.cells.map((c) => gridToScreen(c.x + 0.5, c.y + 0.5));
  const summit = gridToScreen(-4.5, -4.5);
  const minX = Math.min(...points.map((p) => p.x)) - 140;
  const maxX = Math.max(...points.map((p) => p.x)) + 140;
  // room above for the mountain range
  const minY = Math.min(...points.map((p) => p.y), summit.y - 420) - 200;
  const maxY = Math.max(...points.map((p) => p.y)) + CLIFF + 100;

  const shore = (include: (kind: CellKind | null) => boolean): Path2D => {
    const cells: Point[] = shape.cells.filter((c) => include(c.kind));
    const path = new Path2D();
    for (const loop of outlines(cells, (x, y) => include(shape.kindAt(x, y)))) {
      smooth(loop, 2).forEach((p, i) => {
        const s = gridToScreen(p.x, p.y);
        if (i === 0) path.moveTo(s.x, s.y);
        else path.lineTo(s.x, s.y);
      });
      path.closePath();
    }
    return path;
  };

  /** A piece of the map the ground tiles cover completely needs no island under it. */
  const hidden = (x: number, y: number) =>
    [[0, 0], [CHUNK, 0], [0, CHUNK], [CHUNK, CHUNK]].every(([dx, dy]) => {
      const gx = ((x + dx) / 32 + (y + dy) / 16) / 2;
      const gy = ((y + dy) / 16 - (x + dx) / 32) / 2;
      return gx > 1 && gy > 1 && gx < width - 3 && gy < height - 3;
    });

  // the river's course, from the waterfall's pool down the top left side
  const course = [gridToScreen(-3.35, 9.9)];
  for (let y = 15; y <= height + 4; y += 1) course.push(gridToScreen(-1.6 + Math.sin(y * 0.45) * 0.35, y));

  const paint = (art: Map<string, HTMLImageElement>) => {
    const land = shore((kind) => kind !== null);
    const front = Math.max(...shape.cells.map((cell) => cell.y)) + 1;
    const west = Math.min(...shape.cells.map((cell) => cell.x));
    const east = Math.max(...shape.cells.map((cell) => cell.x)) + 1;
    // the front row's own west end: the extra land behind the waterfall is wider than the beach
    const shoreFrom = gridToScreen(Math.min(...shape.cells.filter((cell) => cell.y === front - 1).map((cell) => cell.x)), front);
    const shoreTo = gridToScreen(east, front);
    const beach = new Path2D();
    beach.moveTo(shoreFrom.x, shoreFrom.y);
    beach.lineTo(shoreTo.x, shoreTo.y);
    // its inland edge wanders a little, so it does not look ruled
    for (let x = east; x >= west; x -= 2) {
      const p = gridToScreen(x, height - 1.5 + noise(x, 3, 75));
      beach.lineTo(p.x, p.y);
    }
    beach.closePath();
    // patches of lighter and darker grass and bare earth, one spot in every few tiles
    const spots = shape.cells
      .filter((cell) => cell.x % 3 === 0 && cell.y % 3 === 0)
      .map((cell) => ({
        ...gridToScreen(cell.x + noise(cell.x, cell.y, 71) * 2, cell.y + noise(cell.x, cell.y, 72) * 2),
        roll: noise(cell.x, cell.y, 73),
        r: 30 + noise(cell.x, cell.y, 74) * 60,
      }));
    const paintPiece = (x0: number, y0: number) => {
        const key = `island_${x0}_${y0}`;
        const canvas = scene.textures.exists(key) ? null : scene.textures.createCanvas(key, CHUNK + 2, CHUNK + 2);
        if (canvas) {
          const g = canvas.getContext();
          const fill = (name: string, fallback: string, scale: number): string | CanvasPattern => {
            const image = art.get(name);
            const pattern = image && g.createPattern(image, 'repeat');
            if (!pattern) return fallback;
            pattern.setTransform(new DOMMatrix([scale, 0, 0, scale * 0.6, 0, 0]));
            return pattern;
          };
          const stroke = (path: Path2D, lineWidth: number, color: string) => {
            g.lineWidth = lineWidth;
            g.strokeStyle = color;
            g.stroke(path);
          };
          g.translate(1 - x0, 1 - y0);
          g.lineJoin = 'round';

          // the rock edge: the land's shape pushed down
          for (let drop = CLIFF; drop >= 2; drop -= 6) {
            // move the shape, not the canvas, so the rock stays put and does not smear into stripes
            const lower = new Path2D();
            lower.addPath(land, new DOMMatrix([1, 0, 0, 1, 0, drop]));
            g.fillStyle = fill('world_tex_rock', '#8a5c3a', 0.5);
            g.fill(lower);
            g.fillStyle = `rgba(120,68,30,${0.35 + (drop / CLIFF) * 0.35})`;
            g.fill(lower);
          }

          g.fillStyle = '#8cb33e';
          g.fill(land);
          g.save();
          g.clip(land);
          for (const spot of spots) {
            if (Math.abs(spot.x - x0 - CHUNK / 2) > CHUNK || Math.abs(spot.y - y0 - CHUNK / 2) > CHUNK) continue;
            g.save();
            g.translate(spot.x, spot.y);
            g.scale(1, 0.5);
            const tone = g.createRadialGradient(0, 0, 0, 0, 0, spot.r);
            const colour = spot.roll > 0.93 ? '222,190,108' : spot.roll > 0.45 ? '168,200,72' : '108,150,46';
            tone.addColorStop(0, `rgba(${colour},${spot.roll > 0.93 ? 0.9 : 0.45})`);
            tone.addColorStop(0.7, `rgba(${colour},${spot.roll > 0.93 ? 0.7 : 0.2})`);
            tone.addColorStop(1, `rgba(${colour},0)`);
            g.fillStyle = tone;
            g.fillRect(-spot.r, -spot.r, spot.r * 2, spot.r * 2);
            g.restore();
          }
          // the beach along the lower left edge
          g.fillStyle = fill('world_tex_sand', '#e8cb8c', 0.6);
          g.fill(beach);
          stroke(beach, 5, '#f6e3b4');
          paintRiver(g, water, water.rim, water.end);
          // pebbles strewn along both banks
          for (let y = water.rim + 30; y < water.end; y += 34) {
            for (const side of [-1, 1]) {
              if (noise(y, side, 76) < 0.45) continue;
              const at = y + noise(y, side, 77) * 20;
              const r = 3 + noise(y, side, 79) * 3.5;
              g.beginPath();
              g.ellipse(water.middle(at) + side * (water.half(at) + 12 + noise(y, side, 78) * 5), at, r, r * 0.65, 0, 0, Math.PI * 2);
              g.fillStyle = noise(y, side, 81) > 0.5 ? '#b9ad9a' : '#d8ceba';
              g.fill();
              g.lineWidth = 2;
              g.strokeStyle = '#5a4128';
              g.stroke();
            }
          }
          g.restore();
          stroke(land, 6, '#5f8a28');
          // a line of surf under the beach
          const surf = new Path2D();
          surf.moveTo(shoreFrom.x, shoreFrom.y + CLIFF);
          surf.lineTo(shoreTo.x, shoreTo.y + CLIFF);
          stroke(surf, 9, 'rgba(235,250,255,0.9)');
          canvas.refresh();
          canvas.add('in', 0, 1, 1, CHUNK, CHUNK);
        }
        scene.add.image(x0, y0, key, 'in').setOrigin(0).setDepth(-10);
    };

    const todo: Array<[number, number]> = [];
    for (let y0 = Math.floor(minY / CHUNK) * CHUNK; y0 < maxY; y0 += CHUNK) {
      for (let x0 = Math.floor(minX / CHUNK) * CHUNK; x0 < maxX; x0 += CHUNK) {
        if (!hidden(x0, y0)) todo.push([x0, y0]);
      }
    }
    // painting them all at once froze the game for over a second: one a frame, the town's first
    const home = gridToScreen(5, 5);
    const away = ([x, y]: [number, number]) => Math.hypot(x + CHUNK / 2 - home.x, y + CHUNK / 2 - home.y);
    todo.sort((a, b) => away(a) - away(b));
    const next = () => {
      const piece = todo.shift();
      if (!piece || !scene.sys.isActive()) return;
      paintPiece(...piece);
      scene.time.delayedCall(0, next);
    };
    next();
  };

  const pieces = scenery(shape);

  /** A puffy white cloud: a few circles on a flat base, painted once. */
  const cloud = (x: number, y: number, w: number, depth: number) => {
    const canvas = scene.textures.exists('cloud') ? null : scene.textures.createCanvas('cloud', 200, 90);
    if (canvas) {
      const g = canvas.getContext();
      const puffs = [[42, 62, 26], [78, 46, 34], [118, 40, 38], [155, 60, 28], [100, 64, 30]];
      for (const [fill, lift] of [['#d6eafc', 0], ['#ffffff', 6]] as const) {
        g.fillStyle = fill;
        for (const [px, py, r] of puffs) {
          g.beginPath();
          g.arc(px, py - lift, r - lift / 2, 0, Math.PI * 2);
          g.fill();
        }
      }
      canvas.refresh();
    }
    const image = scene.add.image(x, y, 'cloud').setDisplaySize(w, w * 0.45).setDepth(depth);
    // each drifts at its own pace and comes back
    if (!still) scene.tweens.add({ targets: image, x: x + 60 + (w % 90), duration: 14_000 + (w % 97) * 120, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  };

  /** A copy of a picture faded towards the sky, for the far range. */
  const hazed = (art: string): string => {
    const key = `${art}_far`;
    const source = scene.textures.get(art).getSourceImage() as HTMLImageElement;
    const canvas = scene.textures.exists(key) ? null : scene.textures.createCanvas(key, source.width, source.height);
    if (canvas) {
      const g = canvas.getContext();
      g.drawImage(source, 0, 0);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(122,181,232,0.6)';
      g.fillRect(0, 0, source.width, source.height);
      canvas.refresh();
    }
    return key;
  };

  const stand = (piece: Scenery) => {
    const size = sizes[piece.art];
    if (!size || !scene.textures.exists(piece.art)) return;
    const p = gridToScreen(piece.x, piece.y);
    const image = scene.add
      .image(p.x, p.y, piece.far ? hazed(piece.art) : piece.art)
      .setOrigin(0.5, /volcano|peak|hill/.test(piece.art) ? 0.86 : 0.9)
      .setDisplaySize(size.width * piece.scale, size.height * piece.scale)
      .setFlipX(piece.flip)
      // the volcano behind everything; along the back edges, whatever stands farther back is covered
      .setDepth(piece.far ? -11 + (piece.x + piece.y) / 1000 : piece.art === 'world_volcano' ? -9 : piece.x < 0 || piece.y < 0 ? -8 + (piece.x + piece.y) / 1000 : depthOf(piece.x, piece.y));
    if (piece.art === 'world_oak') image.setTint(0xd2e6bc); // toned to sit with the pines and the forest
    // a breeze through the back forest: one tree in six, so a phone is not asked to move them all
    if (!still && /world_(oak|pine)/.test(piece.art) && noise(piece.x, piece.y, 95) < 0.16) {
      scene.tweens.add({ targets: image, angle: { from: -2.2, to: 2.2 }, duration: 1900 + noise(piece.x, piece.y, 96) * 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  };

  // where the pool is inside the waterfall's picture: the water under the fall, and the rim below it
  const fallPiece = pieces.find((p) => p.art === 'world_peak_h')!;
  const fallSize = sizes.world_peak_h;
  const fallFoot = gridToScreen(fallPiece.x, fallPiece.y);
  const inFall = (sx: number, sy: number) => ({
    x: fallFoot.x + (sx - 0.5) * fallSize.width * fallPiece.scale,
    y: fallFoot.y + (sy - 0.86) * fallSize.height * fallPiece.scale,
  });
  const water = riverShape([inFall(0.565, 0.9), ...course], inFall(0.5, 0.968).y);

  /** The pool's rim opened into the river, painted over the waterfall picture. */
  const outlet = () => {
    if (scene.textures.exists('outlet')) return;
    const [left, top, bottom] = [water.middle(water.rim) - 80, water.rim - 22, water.rim + 80];
    const canvas = scene.textures.createCanvas('outlet', 160, Math.ceil(bottom - top))!;
    const g = canvas.getContext();
    g.translate(-left, -top);
    paintRiver(g, water, top, bottom);
    canvas.refresh();
    scene.add.image(left, top, 'outlet').setOrigin(0).setDepth(-8 + (fallPiece.x + fallPiece.y) / 1000 + 0.0001);
  };

  // the scene's forest is drawn from these too, so they are loaded with the island's own
  const forest = ['world_jungle_a', 'world_jungle_b', 'world_jungle_c', 'world_rock_a'];
  const names = [...new Set([...pieces.map((p) => p.art), ...forest, 'world_tex_rock', 'world_tex_sand'])];
  void Promise.all(names.map(loadArt)).then((loaded) => {
    if (!scene.sys.isActive()) return;
    const art = new Map(loaded.filter((entry) => entry !== null));
    for (const [name, image] of art) if (!scene.textures.exists(name)) scene.textures.addImage(name, image);
    paint(art);
    pieces.forEach(stand);
    outlet();
    // clouds behind the mountains along both back edges, and two drifting past the summit
    for (let at = 4; at < width - 3; at += 11) {
      for (const p of at < height - 3 ? [gridToScreen(at, -6), gridToScreen(-13, at)] : [gridToScreen(at, -6)]) {
        cloud(p.x + (noise(at, 1, 80) - 0.5) * 200, p.y - 150 - noise(at, p.x > 0 ? 2 : 3, 80) * 170, 130 + noise(at, 4, 80) * 130, -12);
      }
    }
    cloud(summit.x - 190, summit.y - 200, 170, -8.9);
    cloud(summit.x + 200, summit.y - 240, 140, -8.9);
    if (!still) {
      const under = (x: number) => {
        const p = gridToScreen(x, Math.max(...shape.cells.map((cell) => cell.y)) + 1);
        return { x: p.x, y: p.y + CLIFF };
      };
      const low = Math.max(...shape.cells.map((cell) => cell.y));
      animateBackdrop(scene, pieces, sizes, course, [under(Math.min(...shape.cells.filter((cell) => cell.y === low).map((cell) => cell.x))), under(Math.max(...shape.cells.map((cell) => cell.x)) + 1)], water);
    }
    onArt();
  });

  return new Phaser.Geom.Rectangle(
    minX - SKY_PADDING,
    minY - SKY_PADDING / 2,
    maxX - minX + SKY_PADDING * 2,
    maxY - minY + SKY_PADDING,
  );
}
