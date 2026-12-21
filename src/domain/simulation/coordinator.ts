import { ECONOMY } from '@/data/balance/economy';
import { advanceCropPlot } from '@/domain/farming/farming';
import { advanceLivestock } from '@/domain/livestock/livestock';
import { jobsFinished } from '@/domain/production/production';
import type { GameState } from '@/domain/world/starterWorld';

export interface SimulationSummary {
  elapsedMs: number;
  cropsReady: number;
  jobsDone: number;
  animalsReady: number;
}

/**
 * Advances every timer to `nowMs` (GDD v3 §11, ADR-0004). Only timers move: money changes
 * from player commands alone. A clock set backwards changes nothing.
 */
export function advanceSimulation(
  state: GameState,
  nowMs: number,
): { state: GameState; summary: SimulationSummary } {
  const elapsedMs = Math.max(0, nowMs - state.lastSimAt);
  if (elapsedMs === 0) {
    return { state, summary: { elapsedMs: 0, cropsReady: 0, jobsDone: 0, animalsReady: 0 } };
  }

  let cropsReady = 0;
  const cropPlots = state.cropPlots.map((plot) => {
    const next = advanceCropPlot(plot, nowMs);
    if (next.status !== plot.status) cropsReady += 1;
    return next;
  });

  let animalsReady = 0;
  const livestock = state.livestock.map((herd) => {
    const next = advanceLivestock(herd, nowMs);
    animalsReady += next.animals.filter((a, i) => a.status !== herd.animals[i].status).length;
    return next;
  });

  const jobsDone = state.factories.reduce(
    (sum, factory) => sum + jobsFinished(factory, state.lastSimAt, nowMs),
    0,
  );

  return {
    state: {
      ...state,
      cropPlots,
      livestock,
      // a night away is the most that counts against the town's larder (GDD v4 §4.2)
      food: { ...state.food, at: state.food.at + Math.max(0, elapsedMs - ECONOMY.needs.awayCapHours * 3_600_000) },
      lastSimAt: nowMs,
    },
    summary: { elapsedMs, cropsReady, jobsDone, animalsReady },
  };
}
