/**
 * Where a camera that zooms about its middle must scroll so that the world spot under `at` (screen pixels) stays put.
 */
export function scrollAfterZoom(
  scroll: { x: number; y: number },
  view: { width: number; height: number },
  at: { x: number; y: number },
  from: number,
  to: number,
): { x: number; y: number } {
  const shift = 1 / from - 1 / to;
  return { x: scroll.x + (at.x - view.width / 2) * shift, y: scroll.y + (at.y - view.height / 2) * shift };
}
