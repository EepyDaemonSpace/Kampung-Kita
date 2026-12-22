/** A weekly feast: four courses in 48 hours, each paid as it is delivered (GDD v4 §4.4). Pure. */
import { ECONOMY } from '@/data/balance/economy';
import { addJamu } from '@/domain/daily/rewardBox';
import { removeItems } from '@/domain/inventory/inventory';
import { generateOrder, makeableGoods } from '@/domain/orders/orders';
import { weekOf } from '@/domain/pacu/pacu';
import type { GameState } from '@/domain/world/starterWorld';

const H = ECONOMY.hajatan;

export interface Course {
  lines: Array<{ itemId: string; quantity: number }>;
  rewardCurrency: number;
  rewardXp: number;
  done: boolean;
}

export interface Hajatan {
  week: number;
  courses: Course[];
  /** Zero until the invitation is accepted. */
  endsAt: number;
  chest: boolean;
}

export const hajatanOpen = (state: GameState): boolean => state.level >= H.level;

/** This week's four courses, offered until accepted; the same save and week give the same feast. */
export function refreshHajatan(state: GameState): GameState {
  if (!hajatanOpen(state)) return state;
  const week = weekOf(state.lastSimAt);
  // one that was accepted runs its full time, even into the next week
  if (state.hajatan.week >= week || (state.hajatan.endsAt > state.lastSimAt && !state.hajatan.chest)) return state;
  const goods = makeableGoods(state);
  if (!goods.length) return state;
  const courses = Array.from({ length: H.courses }, (_, i) => {
    const order = generateOrder(state.orderSeed + week * 911 + i, i + 1, goods, state.level);
    const lines = order.lines.map((l) => ({ ...l, quantity: l.quantity * H.quantityTimes }));
    return { lines, rewardCurrency: order.rewardCurrency * H.quantityTimes * H.payMultiplier, rewardXp: order.rewardXp * H.quantityTimes, done: false };
  }).map((c) => ({ ...c, rewardCurrency: Math.round(c.rewardCurrency) }));
  return { ...state, hajatan: { week, courses, endsAt: 0, chest: false } };
}

type Result = { ok: boolean; state: GameState; xp: number; error?: 'NOT_READY' | 'INSUFFICIENT_INPUTS' };
const no = (state: GameState, error: 'NOT_READY' | 'INSUFFICIENT_INPUTS'): Result => ({ ok: false, state, xp: 0, error });

export function acceptHajatan(state: GameState): Result {
  if (!state.hajatan.courses.length || state.hajatan.endsAt) return no(state, 'NOT_READY');
  return { ok: true, xp: 0, state: { ...state, hajatan: { ...state.hajatan, endsAt: state.lastSimAt + H.hours * 3_600_000 } } };
}

/** Delivers one course while the feast is on; the last one opens the chest too. */
export function deliverCourse(state: GameState, index: number): Result {
  const { hajatan } = state;
  const course = hajatan.courses[index];
  if (!course || course.done || !hajatan.endsAt || state.lastSimAt > hajatan.endsAt) return no(state, 'NOT_READY');
  let inventory = state.inventory;
  for (const line of course.lines) {
    const taken = removeItems(inventory, line.itemId, line.quantity);
    if (!taken.ok) return no(state, 'INSUFFICIENT_INPUTS');
    inventory = taken.inventory;
  }
  const courses = hajatan.courses.map((c, i) => (i === index ? { ...c, done: true } : c));
  const all = courses.every((c) => c.done);
  return {
    ok: true,
    xp: course.rewardXp,
    state: addJamu(
      {
        ...state,
        inventory,
        currency: state.currency + course.rewardCurrency,
        kepeng: state.kepeng + (all ? H.chestKepeng : 0),
        hajatan: { ...hajatan, courses, chest: all },
      },
      all ? H.chestJamu : 0,
    ),
  };
}
