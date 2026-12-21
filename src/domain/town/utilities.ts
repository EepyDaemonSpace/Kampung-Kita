/** Electricity from level 18: a town that draws more than it has works more slowly (GDD v4 §3). Pure. */
import { ECONOMY } from '@/data/balance/economy';
import { isBuilt } from '@/domain/town/construction';
import { crew, staffed } from '@/domain/town/workers';
import type { GameState } from '@/domain/world/starterWorld';

const U = ECONOMY.utilities;

/** What the running workshops draw, and what the town can give. */
export function power(state: GameState): { demand: number; supply: number } {
  const running = staffed(state);
  const demand = state.world.buildings
    .filter((b) => b.definitionId in ECONOMY.workshops && running.has(b.instanceId))
    .reduce((sum, b) => sum + crew(b), 0);
  const stations = state.world.buildings.filter((b) => b.definitionId === 'gardu' && isBuilt(b, state.lastSimAt)).length;
  return { demand, supply: U.base + stations * U.perStation };
}

/** How much longer a batch takes while the town is short of power. Nothing ever stops. */
export function powerFactor(state: GameState): number {
  if (state.level < U.level) return 1;
  const { demand, supply } = power(state);
  return demand > supply ? 1 + U.slowWhenShort : 1;
}
