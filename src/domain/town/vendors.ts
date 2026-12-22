/** Street vendors on the roads, from the alun-alun (GDD v4 §4.3). Pure: where they stand is worked out, not stored. */
import { ECONOMY } from '@/data/balance/economy';
import { hasProject } from '@/domain/projects/projects';
import type { GameState } from '@/domain/world/starterWorld';

export const VENDOR_KINDS = ['bakso', 'cendol', 'sayur'] as const;
export interface Vendor {
  kind: (typeof VENDOR_KINDS)[number];
  x: number;
  y: number;
}

/** Up to `eras.vendors` carts, one on each of that many road tiles spread evenly along the roads. */
export function vendors(state: GameState): Vendor[] {
  if (!hasProject(state, 'alun_alun')) return [];
  const roads = state.world.buildings.filter((b) => b.definitionId === 'road').sort((a, b) => a.originX - b.originX || a.originY - b.originY);
  const count = Math.min(ECONOMY.eras.vendors, roads.length);
  return Array.from({ length: count }, (_, i) => {
    const tile = roads[Math.floor(((i + 0.5) * roads.length) / count)];
    return { kind: VENDOR_KINDS[i % VENDOR_KINDS.length], x: tile.originX, y: tile.originY };
  });
}
