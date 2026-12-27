/**
 * What each building is for, as numbers the building's sheet can show: every building does something,
 * directly (a field, a workshop) or by what it lets the town do (a well, a lumbung, a decoration) (GDD v4 §4.2, §8).
 * The effects themselves live in their own rules; this only reads them. Pure.
 */
import { isSurface } from '@/domain/world/surfaces';
import { ECONOMY } from '@/data/balance/economy';
import { getUsedCapacity } from '@/domain/inventory/inventory';
import { warungBonus } from '@/domain/town/bonuses';
import { distance } from '@/domain/town/needs';
import { isBuilt } from '@/domain/town/construction';
import { power, water } from '@/domain/town/utilities';
import type { GameState } from '@/domain/world/starterWorld';
import type { PlacedBuilding } from '@/domain/world/types';

/** The panel a function card can open for the player. */
export type FunctionAction = 'orders' | 'inventory';

export interface BuildingFunction {
  /** Names the sentence `fn.<group>` that says what this building is for. */
  group: string;
  /** Live numbers; a fact with no value is a line of text (its label). */
  facts: Array<{ labelKey: string; value: string }>;
  action?: FunctionAction;
}

const PENS = [...Object.values(ECONOMY.animals), ...Object.values(ECONOMY.park)].map((a) => a.building);

/** Fields, houses, the woodcutter's hut, workshops, pens and roads have sheets of their own. */
export const hasOwnSheet = (definitionId: string): boolean =>
  ['sawah', 'rumah', 'rumah_penebang'].includes(definitionId) || isSurface(definitionId) || definitionId in ECONOMY.workshops || PENS.includes(definitionId);

const homesNear = (state: GameState, at: PlacedBuilding, reach: number): PlacedBuilding[] =>
  state.world.buildings.filter((h) => h.definitionId === 'rumah' && isBuilt(h, state.lastSimAt) && distance(h, at) <= reach);

const homeCount = (state: GameState): number => state.world.buildings.filter((h) => h.definitionId === 'rumah' && isBuilt(h, state.lastSimAt)).length;

/** What this building is for and how it is doing, or null for one with a sheet of its own. */
export function buildingFunction(state: GameState, b: PlacedBuilding): BuildingFunction | null {
  const id = b.definitionId;
  const needs = ECONOMY.needs.civic as Record<string, { level: number }>;
  const community = ECONOMY.community as Record<string, { capBonus: number }>;

  if (id === 'warung') {
    return {
      group: 'warung',
      action: 'orders',
      facts: [
        { labelKey: 'fn.fact.orderBonus', value: `+${Math.round(warungBonus(state.world, state.lastSimAt) * 100)}%` },
        { labelKey: 'fn.fact.homesNear', value: String(homesNear(state, b, ECONOMY.town.reach.warung).length) },
      ],
    };
  }
  if (id === 'lumbung') {
    return { group: 'lumbung', action: 'inventory', facts: [{ labelKey: 'fn.fact.stored', value: `${getUsedCapacity(state.inventory)}/${state.inventory.capacity}` }] };
  }
  if (id === 'sumur') {
    return {
      group: 'sumur',
      facts: [
        { labelKey: 'fn.fact.homes', value: String(homeCount(state)) },
        { labelKey: 'fn.fact.water', value: `${water(state).demand}/${water(state).supply}` },
        { labelKey: 'fn.fact.fields', value: String(state.world.buildings.filter((f) => f.definitionId === 'sawah' && distance(f, b) <= ECONOMY.town.wateredField.reach).length) },
      ],
    };
  }
  if (id in community) {
    const facts = community[id].capBonus ? [{ labelKey: 'fn.fact.room', value: `+${community[id].capBonus}` }] : [];
    if (id in needs) facts.push({ labelKey: 'fn.fact.homes', value: String(homeCount(state)) });
    if (id === 'balai_desa') facts.push({ labelKey: 'fn.fact.builders', value: '+1' });
    return { group: id, facts };
  }
  if (id === 'menara_air') {
    const { demand, supply } = water(state);
    return { group: 'menara_air', facts: [{ labelKey: 'fn.fact.water', value: `${demand}/${supply}` }] };
  }
  if (id === 'gardu') {
    const { demand, supply } = power(state);
    return { group: 'gardu', facts: [{ labelKey: 'fn.fact.power', value: `${demand}/${supply}` }] };
  }
  if (id.startsWith('deco_')) {
    return { group: 'deco', facts: [{ labelKey: 'fn.fact.homesNear', value: String(homesNear(state, b, ECONOMY.town.appeal.reach).length) }] };
  }
  if (id === 'stasiun_kecil') return { group: id, facts: [] };
  if (id.startsWith('landmark_')) {
    // what the finished project gave the village: its own effect sentence
    return { group: 'landmark', facts: [{ labelKey: `project.${id.slice('landmark_'.length)}.effect`, value: '' }] };
  }
  if (id.startsWith('shop_')) return { group: 'shop', facts: [] };
  return null;
}
