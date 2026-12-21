/** What stands idle until the player gives it something to do (GDD §14.1). Pure. */
import { isBuilt } from '@/domain/town/construction';
import { crew, staffed } from '@/domain/town/workers';
import type { GameState } from '@/domain/world/starterWorld';
import type { PlacedBuilding } from '@/domain/world/types';

export interface Waiting {
  /** 'short': it has no workers, which looks nothing like merely idle. */
  kind: 'field' | 'herd' | 'workshop' | 'short';
  building: PlacedBuilding;
}

export function waiting(state: GameState): Waiting[] {
  const empty = new Set(state.cropPlots.filter((p) => p.status === 'EMPTY').map((p) => p.buildingInstanceId));
  const hungry = new Set(state.livestock.filter((h) => h.animals.some((a) => a.status === 'IDLE')).map((h) => h.buildingInstanceId));
  const idle = new Set(state.factories.filter((f) => f.jobs.length === 0).map((f) => f.buildingInstanceId));
  const able = staffed(state);
  return state.world.buildings.flatMap((building): Waiting[] => {
    const id = building.instanceId;
    const short = crew(building) > 0 && !able.has(id) && !state.paused.includes(id);
    const kind = empty.has(id) ? 'field' : short ? 'short' : hungry.has(id) ? 'herd' : idle.has(id) ? 'workshop' : null;
    return kind && isBuilt(building, state.lastSimAt) ? [{ kind, building }] : [];
  });
}
