/** Buildings take time and wood to put up (design/gdd/town-building.md §3.1). Pure. */
import { ECONOMY } from '@/data/balance/economy';
import type { BuildingDefinition, PlacedBuilding } from '@/domain/world/types';

const T = ECONOMY.town;
type BuildClass = keyof typeof T.buildMinutes;

export const isBuilt = (b: Pick<PlacedBuilding, 'readyAt' | 'placedAt'>, now: number): boolean => b.readyAt <= now || b.readyAt <= b.placedAt;

/** Builders beyond the usual: the village gate and one bought in the shop. */
export const extraBuilders = (state: { projects: Record<string, { done: boolean }>; boughtBuilder: boolean }): number =>
  (state.projects.gapura?.done ? 1 : 0) + (state.boughtBuilder ? 1 : 0);

/** Null for what needs no builder: fields, roads, decorations and wells. */
export function buildClass(id: string): BuildClass | null {
  if (id in ECONOMY.community) return 'community';
  if (id in ECONOMY.workshops || [...Object.values(ECONOMY.animals), ...Object.values(ECONOMY.park)].some((a) => a.building === id)) return 'workshop';
  return ['rumah', 'warung', 'rumah_penebang', 'lumbung', 'gardu', 'menara_air'].includes(id) ? 'house' : null;
}

export const builders = (buildings: readonly PlacedBuilding[], now: number, extra = 0): number =>
  extra + T.builders + (buildings.some((b) => b.definitionId === 'balai_desa' && isBuilt(b, now)) ? 1 : 0);

/** When a builder is next free: now, or when enough of the work in hand has finished. */
export function queueStart(buildings: readonly PlacedBuilding[], now: number, extra = 0): number {
  const busy = buildings.filter((b) => !isBuilt(b, now)).map((b) => b.readyAt).sort((a, b) => a - b);
  const free = builders(buildings, now, extra);
  return busy.length < free ? now : busy[busy.length - free];
}

/** What a new building takes and when it will be ready. */
export function buildPlan(
  buildings: readonly PlacedBuilding[],
  def: BuildingDefinition,
  now: number,
  extra = 0,
): { materials: Record<string, number>; readyAt: number } {
  const kind = buildClass(def.id);
  if (!kind) return { materials: def.materialCost ?? {}, readyAt: now };
  const first = !buildings.some((b) => b.definitionId === def.id);
  // what a new town is founded with asks for no wood, or it could never start
  const free = T.noMaterials.includes(def.id) || (def.id === 'rumah' && first);
  const materials: Record<string, number> = def.materialCost ?? (free ? {} : T.buildMaterials[kind]);
  const ms = first ? T.firstBuildSeconds * 1000 : T.buildMinutes[kind] * 60_000;
  return { materials, readyAt: queueStart(buildings, now, extra) + ms };
}
