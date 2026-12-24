import { isRoad } from '@/domain/world/surfaces';
import type { PlacedBuilding, WorldState } from './types';

/** Tiles beside a footprint, sides only. */
const around = (b: PlacedBuilding): Array<[number, number]> => {
  const out: Array<[number, number]> = [];
  for (let x = b.originX; x < b.originX + b.footprint.width; x++) out.push([x, b.originY - 1], [x, b.originY + b.footprint.height]);
  for (let y = b.originY; y < b.originY + b.footprint.height; y++) out.push([b.originX - 1, y], [b.originX + b.footprint.width, y]);
  return out;
};

/** Whether an unbroken road runs from this building to the warung. Roads only ever give a bonus. */
export function connectedToWarung(world: WorldState, building: PlacedBuilding): boolean {
  const warung = world.buildings.find((b) => b.definitionId === 'warung');
  if (!warung) return false;
  const road = (x: number, y: number) => isRoad(world.terrain[y]?.[x]);
  const goal = new Set(around(warung).map(([x, y]) => `${x},${y}`));
  const queue = around(building).filter(([x, y]) => road(x, y));
  const seen = new Set(queue.map(([x, y]) => `${x},${y}`));
  while (queue.length) {
    const [x, y] = queue.pop()!;
    if (goal.has(`${x},${y}`)) return true;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
      if (road(nx, ny) && !seen.has(`${nx},${ny}`)) {
        seen.add(`${nx},${ny}`);
        queue.push([nx, ny]);
      }
    }
  }
  return false;
}
