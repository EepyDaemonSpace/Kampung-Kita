export interface IsoPoint {
  x: number;
  y: number;
}

export interface GridCoord {
  x: number;
  y: number;
}

export const DEFAULT_TILE_WIDTH = 64;
export const DEFAULT_TILE_HEIGHT = 32;

/**
 * Converts logical grid coordinates (x, y) to 2D isometric world coordinates.
 * Matches GDD §7.2.
 */
export function gridToScreen(
  gridX: number,
  gridY: number,
  tileWidth = DEFAULT_TILE_WIDTH,
  tileHeight = DEFAULT_TILE_HEIGHT,
): IsoPoint {
  return {
    x: ((gridX - gridY) * tileWidth) / 2,
    y: ((gridX + gridY) * tileHeight) / 2,
  };
}

/**
 * Converts 2D isometric world coordinates back to fractional logical grid coordinates.
 */
export function screenToGrid(
  screenX: number,
  screenY: number,
  tileWidth = DEFAULT_TILE_WIDTH,
  tileHeight = DEFAULT_TILE_HEIGHT,
): GridCoord {
  const halfW = tileWidth / 2;
  const halfH = tileHeight / 2;
  const gridX = (screenX / halfW + screenY / halfH) / 2;
  const gridY = (screenY / halfH - screenX / halfW) / 2;
  return { x: gridX, y: gridY };
}

/**
 * Converts world coordinates to integer tile coordinates using floor rounding.
 */
export function screenToTile(
  screenX: number,
  screenY: number,
  tileWidth = DEFAULT_TILE_WIDTH,
  tileHeight = DEFAULT_TILE_HEIGHT,
): GridCoord {
  const { x, y } = screenToGrid(screenX, screenY, tileWidth, tileHeight);
  return {
    x: Math.floor(x),
    y: Math.floor(y),
  };
}

/**
 * How much to scale a building's picture: the longer side of its plot in tiles over the longer side of the plot the picture
 * was drawn for. The longer side, so a long building turned on its side (2x1 to 1x2) is not drawn at half the size.
 */
export const footprintScale = (art: { width: number; height: number } | undefined, plot: { width: number; height: number }): number =>
  art ? Math.max(plot.width, plot.height) / Math.max(art.width, art.height) : 1;
