interface Drawn {
  x: number;
  y: number;
  displayWidth: number;
  displayHeight: number;
  originX: number;
  originY: number;
  flipX: boolean;
  frame: { width: number; height: number };
}

/** The pixel of a sprite's picture under a world point, or null when the point misses the picture. */
export function texturePoint(point: { x: number; y: number }, sprite: Drawn): { x: number; y: number } | null {
  const u = (point.x - (sprite.x - sprite.displayWidth * sprite.originX)) / sprite.displayWidth;
  const v = (point.y - (sprite.y - sprite.displayHeight * sprite.originY)) / sprite.displayHeight;
  if (u < 0 || u >= 1 || v < 0 || v >= 1) return null;
  const across = Math.floor(u * sprite.frame.width);
  return { x: sprite.flipX ? sprite.frame.width - 1 - across : across, y: Math.floor(v * sprite.frame.height) };
}
