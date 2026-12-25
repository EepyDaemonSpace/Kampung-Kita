/** Village celebrations on fixed calendar days (GDD v3 §19.2). Pure. */
import { wallClock } from '@/shared/calendar';
import { ECONOMY } from '@/data/balance/economy';
import { addJamu } from '@/domain/daily/rewardBox';
import { removeItems } from '@/domain/inventory/inventory';
import type { GameState } from '@/domain/world/starterWorld';

export interface EventStep {
  needs: Record<string, number>;
  kepeng?: number;
  jamu?: number;
  item?: string;
}
export interface SeasonalEvent {
  id: string;
  month: number;
  from: number;
  to: number;
  steps: EventStep[];
}

export type EventError = 'NO_EVENT' | 'LOCKED' | 'ALREADY_DONE' | 'INSUFFICIENT_INPUTS';

/** The celebration on at this moment by the device's calendar, if any. */
export function activeEvent(nowMs: number): SeasonalEvent | null {
  const date = wallClock(nowMs);
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  return (ECONOMY.events.list as unknown as SeasonalEvent[]).find((e) => e.month === month && day >= e.from && day <= e.to) ?? null;
}

/** The mark that a step was paid this year. */
export const stepKey = (event: SeasonalEvent, step: number, nowMs: number): string => `${event.id}-${wallClock(nowMs).getUTCFullYear()}:${step}`;

/** Gives one step's goods and takes its reward, once a year. */
export function celebrate(state: GameState, step: number): { ok: boolean; state: GameState; error?: EventError } {
  const fail = (error: EventError) => ({ ok: false, state, error });
  if (state.level < ECONOMY.events.level) return fail('LOCKED');
  const event = activeEvent(state.lastSimAt);
  const wanted = event?.steps[step];
  if (!event || !wanted) return fail('NO_EVENT');
  const key = stepKey(event, step, state.lastSimAt);
  if (state.eventsDone.includes(key)) return fail('ALREADY_DONE');

  let inventory = state.inventory;
  for (const [id, qty] of Object.entries(wanted.needs)) {
    const taken = removeItems(inventory, id, qty);
    if (!taken.ok) return fail('INSUFFICIENT_INPUTS');
    inventory = taken.inventory;
  }
  const item = wanted.item && !state.owned.includes(wanted.item) ? [wanted.item] : [];
  return {
    ok: true,
    state: addJamu(
      {
        ...state,
        inventory,
        kepeng: state.kepeng + (wanted.kepeng ?? 0),
        owned: [...state.owned, ...item],
        eventsDone: [...state.eventsDone, key],
      },
      wanted.jamu ?? 0,
    ),
  };
}
