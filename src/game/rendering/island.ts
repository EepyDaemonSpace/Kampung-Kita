import * as Phaser from 'phaser';
import metrics from '@/assets/gen/world/world.json';
import { gridToScreen } from '@/shared/math/isometric';
import { outlines, smooth, type Point } from './coastline';
import { islandShape, noise, scenery, type CellKind, type Scenery } from './islandShape';

export const SEA_COLOR = 0x2a7f93;
const SEA_PADDING = 620;
const CLIFF = 46;
/** The island is painted in pieces: one texture for all of it would be too big for a phone. */
const CHUNK = 1024;

const urls = import.meta.glob<string>('@/assets/gen/world/*.webp', { eager: true, import: 'default' });
const sizes = metrics as Record<string, { width: number; height: number }>;
/** The painted jukung, used for the boats once it has been drawn. */
const NEW_BOAT = Object.values(import.meta.glob<string>('@/assets/gen/boat_jukung.webp', { eager: true, import: 'default' }))[0];

function loadArt(name: string): Promise<[string, HTMLImageElement] | null> {
  const url = name === 'world_jukung' && NEW_BOAT ? NEW_BOAT : Object.entries(urls).find(([path]) => path.endsWith(`/${name}.webp`))?.[1];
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
 * Paints the island (shallows, cliffs, beach, jungle floor) and stands its scenery on it.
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
  const volcano = gridToScreen(-4.5, -4.5);
  const minX = Math.min(...points.map((p) => p.x)) - 140;
  const maxX = Math.max(...points.map((p) => p.x)) + 140;
  // room above for the peaks
  const minY = Math.min(...points.map((p) => p.y), volcano.y - 420) - 200;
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

  const paint = (art: Map<string, HTMLImageElement>) => {
    const land = shore((kind) => kind !== null);
    const green = shore((kind) => kind === 'ground' || kind === 'wild');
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

          // shallows and surf lie at the foot of the cliffs
          g.save();
          g.translate(0, CLIFF);
          stroke(land, 230, 'rgba(86,178,178,0.35)');
          stroke(land, 120, 'rgba(108,198,188,0.5)');
          stroke(land, 50, 'rgba(150,222,205,0.65)');
          stroke(land, 12, 'rgba(240,252,248,0.9)');
          g.restore();

          // the cliff is the shore's shape pushed down to the water
          for (let drop = CLIFF; drop >= 2; drop -= 6) {
            // move the shape, not the canvas, so the rock stays put and does not smear into stripes
            const lower = new Path2D();
            lower.addPath(land, new DOMMatrix([1, 0, 0, 1, 0, drop]));
            g.fillStyle = '#8a5c3a';
            g.fill(lower);
            g.fillStyle = `rgba(52,26,12,${(drop / CLIFF) * 0.45})`;
            g.fill(lower);
          }

          g.fillStyle = fill('world_tex_sand', '#e8cb8c', 0.6);
          g.fill(land);
          stroke(land, 5, '#f6e3b4');

          stroke(green, 30, 'rgba(98,142,60,0.35)');
          stroke(green, 13, 'rgba(98,142,60,0.75)');
          g.fillStyle = fill('world_tex_jungle', '#55853a', 0.55);
          g.fill(green);
          g.fillStyle = 'rgba(96,140,62,0.35)';
          g.fill(green);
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

  const stand = (piece: Scenery) => {
    const size = sizes[piece.art];
    if (!size || !scene.textures.exists(piece.art)) return;
    const p = gridToScreen(piece.x, piece.y);
    const boat = piece.art === 'world_jukung';
    const image = scene.add
      .image(p.x, p.y + (boat ? CLIFF : 0), piece.art)
      .setOrigin(0.5, /volcano|peak/.test(piece.art) ? 0.86 : 0.9)
      .setDisplaySize(size.width * piece.scale, size.height * piece.scale)
      .setFlipX(piece.flip)
      // the range stands behind everything, nearer peaks in front of farther ones
      .setDepth(piece.art === 'world_volcano' ? -9 : piece.art.startsWith('world_peak') ? -8 + (piece.x + piece.y) / 1000 : boat ? -5 : depthOf(piece.x, piece.y));
    // the distant range is washed toward the sky so it reads as far away
    if (piece.art.startsWith('world_peak') && Math.min(piece.x, piece.y) < -5) image.setTint(0x8fb4bd);
    if (boat) image.setScale((size.width * piece.scale) / image.width); // keeps the picture's own shape
    if (boat && !still) {
      scene.tweens.add({ targets: image, y: image.y + 6, angle: 2, duration: 2200, yoyo: true, repeat: -1 });
      // out along the coast and back, turning round at each end
      const toLeft = piece.flip;
      scene.tweens.add({ targets: image, x: image.x + (toLeft ? -120 : 120), duration: 16_000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', onYoyo: () => image.setFlipX(!toLeft), onRepeat: () => image.setFlipX(toLeft) });
    }
  };

  // the jungle clumps are not island scenery, but the scene's forest needs them loaded
  const forest = ['world_jungle_a', 'world_jungle_b', 'world_jungle_c'];
  const names = [...new Set([...pieces.map((p) => p.art), ...forest, 'world_tex_sand', 'world_tex_sea', 'world_tex_jungle'])];
  void Promise.all(names.map(loadArt)).then((loaded) => {
    if (!scene.sys.isActive()) return;
    const art = new Map(loaded.filter((entry) => entry !== null));
    for (const [name, image] of art) if (!scene.textures.exists(name)) scene.textures.addImage(name, image);
    paint(art);
    pieces.forEach(stand);
    onArt();
    if (art.has('world_tex_sea')) {
      const sea = scene.add
        // far past the camera's bounds, so a wide screen never shows where the water ends
        .tileSprite(minX - SEA_PADDING * 3, minY - SEA_PADDING * 2, maxX - minX + SEA_PADDING * 6, maxY - minY + SEA_PADDING * 4, 'world_tex_sea')
        .setOrigin(0)
        .setTileScale(0.8, 0.48)
        .setAlpha(0.55)
        .setDepth(-30);
      if (!still) scene.tweens.add({ targets: sea, tilePositionX: 512, duration: 60_000, repeat: -1 });
    }
  });

  // glints on the open sea
  for (let i = 0; i < 160; i++) {
    const x = minX - SEA_PADDING / 2 + noise(i, 1, 40) * (maxX - minX + SEA_PADDING);
    const y = minY + noise(i, 2, 41) * (maxY - minY + SEA_PADDING / 2);
    const glint = scene.add.ellipse(x, y, 16 + noise(i, 3, 42) * 18, 2.5, 0xffffff, 0.22).setDepth(-20);
    if (!still) {
      scene.tweens.add({ targets: glint, alpha: 0.03, x: x + 14, duration: 1800 + noise(i, 4, 43) * 1800, yoyo: true, repeat: -1 });
    }
  }

  // a slow plume from the crater
  for (let i = 0; i < 3 && !still; i++) {
    const puff = scene.add.circle(volcano.x, volcano.y - 250, 24, 0xf4f1ea, 0.55).setDepth(-8);
    scene.tweens.add({ targets: puff, x: puff.x + 70, y: puff.y - 140, scale: 2.6, alpha: 0, duration: 5200, delay: i * 1700, repeat: -1 });
  }

  return new Phaser.Geom.Rectangle(
    minX - SEA_PADDING,
    minY - SEA_PADDING / 2,
    maxX - minX + SEA_PADDING * 2,
    maxY - minY + SEA_PADDING,
  );
}
