/**
 * What the town needs and how content it is (GDD v4 §4.2, §6.2, §6.4). Food is a meter the player
 * refills; the other needs are met once a building of that kind is finished, wherever it stands.
 * Nothing is ever taken away: a sad town only earns and builds more slowly. Pure.
 */
import { ECONOMY, priceOf } from '@/data/balance/economy';
import { baseId, takeGoods } from '@/domain/inventory/inventory';
import { activeEvent } from '@/domain/events/events';
import { hasProject, type ProjectId } from '@/domain/projects/projects';
import { isBuilt } from '@/domain/town/construction';
import type { GameState } from '@/domain/world/starterWorld';

const N = ECONOMY.needs;
const HOUR = 3_600_000;

export type TownNeed = 'food' | keyof typeof N.civic;
export interface Food {
  value: number;
  at: number;
}

/** The meter as it stands now: it drains with time and size. */
export function foodNow(state: GameState): number {
  // time away beyond a night is skipped by moving `food.at` on (see the simulation)
  const hours = Math.max(0, state.lastSimAt - state.food.at) / HOUR;
  return Math.max(0, state.food.value - (N.drainBase + state.population / N.drainPerPeople) * hours);
}

/** What else meets a civic need besides its own building: other buildings, a finished project, a festival. */
interface Alternatives {
  alsoBy?: string[];
  project?: ProjectId;
  festival?: boolean;
}

/**
 * A need is met, 100, once one finished building of its kind stands anywhere in the village: the well or the water
 * tower, the posyandu or the clinic, the pendopo, the finished alun-alun or any festival while it is on. Else 0.
 */
export function coverage(state: GameState, building: keyof typeof N.civic): number {
  const more = N.civic[building] as Alternatives & { level: number };
  const kinds = [building as string, ...(more.alsoBy ?? [])];
  if (state.world.buildings.some((b) => kinds.includes(b.definitionId) && isBuilt(b, state.lastSimAt))) return 100;
  if (more.project && hasProject(state, more.project)) return 100;
  return more.festival && activeEvent(state.lastSimAt) ? 100 : 0;
}

/** The needs the town has grown into, each scored 0 to 100. */
export function needScores(state: GameState): Array<{ need: TownNeed; score: number }> {
  if (state.level < N.foodLevel) return [];
  const civic = (Object.keys(N.civic) as Array<keyof typeof N.civic>)
    .filter((b) => state.level >= N.civic[b].level)
    // one the town has not built for yet (or is still building) is half met: a new need is a goal, not a punishment
    .map((b) => ({ need: b as TownNeed, score: coverage(state, b) ? 100 : N.unbuiltScore }));
  return [{ need: 'food', score: Math.round(foodNow(state)) }, ...civic];
}

export function happiness(state: GameState): number {
  const scores = needScores(state);
  // before the town asks for anything it is simply content
  return scores.length ? Math.round(scores.reduce((sum, s) => sum + s.score, 0) / scores.length) : N.content;
}

export type Mood = 'happy' | 'fine' | 'unhappy';
export const mood = (value: number): Mood => (value >= N.happyAt ? 'happy' : value < N.unhappyBelow ? 'unhappy' : 'fine');

/** An unhappy town works a tenth slower. */
export const workFactor = (state: GameState): number => (mood(happiness(state)) === 'unhappy' ? 1 + N.slowWhenUnhappy : 1);

/** Food points a delivery of goods is worth: dearer goods feed more, a bigger town needs more. */
export const foodPoints = (population: number, itemId: string, quantity: number): number =>
  (priceOf(baseId(itemId)) * quantity * N.pointsPerKoin) / Math.max(1, population);

export function feedTown(state: GameState, itemId: string, quantity: number): { ok: boolean; state: GameState; error?: 'LOCKED' | 'INSUFFICIENT_INPUTS' | 'TOWN_FULL' } {
  if (state.level < N.foodLevel) return { ok: false, state, error: 'LOCKED' };
  const now = foodNow(state);
  if (now >= 100) return { ok: false, state, error: 'TOWN_FULL' };
  const taken = takeGoods(state.inventory, itemId, quantity);
  if (!taken) return { ok: false, state, error: 'INSUFFICIENT_INPUTS' };
  const value = Math.min(100, now + foodPoints(state.population, itemId, quantity));
  return { ok: true, state: { ...state, inventory: taken.inventory, food: { value, at: state.lastSimAt } } };
}

/** Tax waiting at the village head's: a few koin per resident an hour, at most eight hours' worth. */
export function taxDue(state: GameState): number {
  if (state.level < N.foodLevel) return 0;
  const hours = Math.min(N.taxCapHours, Math.max(0, state.lastSimAt - state.taxAt) / HOUR);
  const factor = { happy: 1 + N.happyTaxBonus, fine: 1, unhappy: 0.5 }[mood(happiness(state))];
  return Math.floor(state.population * N.taxPerResidentHour * hours * factor);
}

export function collectTax(state: GameState): { ok: boolean; state: GameState; error?: 'NOT_READY' } {
  const due = taxDue(state);
  if (due <= 0) return { ok: false, state, error: 'NOT_READY' };
  return { ok: true, state: { ...state, currency: state.currency + due, taxAt: state.lastSimAt } };
}
