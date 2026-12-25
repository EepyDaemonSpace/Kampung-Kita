/**
 * Build mode's draft (GDD v4 §4.11): a list of steps, shown over the live town and applied only on commit.
 * The town is never copied, so the clock keeps running and nothing half-arranged is ever saved. Pure.
 */
import { GameController, type GameCommand } from '@/application/controllers/gameController';
import { ECONOMY } from '@/data/balance/economy';
import type { GameState } from '@/domain/world/starterWorld';

export type LayoutStep = Extract<
  GameCommand,
  { type: 'MOVE_BUILDING' | 'MOVE_GROUP' | 'ROTATE_BUILDING' | 'STORE_BUILDING' | 'PLACE_STORED' | 'SELL_BUILDING' | 'REPLACE_BUILDING' | 'CLEAR_SOIL' }
>;

export interface Draft {
  steps: LayoutStep[];
  future: LayoutStep[];
  /** Steps too old to take back. */
  fixed: number;
}

export const openDraft = (): Draft => ({ steps: [], future: [], fixed: 0 });

let last: { state: GameState; draft: Draft; town: GameState } | null = null;

/** The town as it would be. */
export function preview(state: GameState, draft: Draft): GameState {
  if (last?.state === state && last.draft === draft) return last.town;
  const scratch = new GameController(state);
  scratch.state = state;
  scratch.arrange(draft.steps);
  last = { state, draft, town: scratch.state };
  return scratch.state;
}

export function addStep(state: GameState, draft: Draft, step: LayoutStep): { ok: true; draft: Draft } | { ok: false; error: string } {
  const steps = [...draft.steps, step];
  const scratch = new GameController(state);
  scratch.state = state;
  const res = scratch.arrange(steps);
  if (!res.ok) return { ok: false, error: res.error! };
  return { ok: true, draft: { steps, future: [], fixed: Math.max(draft.fixed, steps.length - ECONOMY.buildMode.undoDepth) } };
}

export function undo(draft: Draft): Draft {
  if (draft.steps.length <= draft.fixed) return draft;
  return { ...draft, steps: draft.steps.slice(0, -1), future: [draft.steps.at(-1)!, ...draft.future] };
}

export function redo(draft: Draft): Draft {
  const [step, ...future] = draft.future;
  return step ? { ...draft, steps: [...draft.steps, step], future } : draft;
}

/** Whether this is open, rich soil with nothing on it: what "select many" can turn back into grass. */
export function isBareSoil(town: GameState, x: number, y: number): boolean {
  const { world } = town;
  if (world.terrain[y]?.[x] !== 'fertile' || !world.unlockedCells[y]?.[x]) return false;
  return !world.buildings.some((b) => x >= b.originX && x < b.originX + b.footprint.width && y >= b.originY && y < b.originY + b.footprint.height);
}

/** The step that putting down on `tile` would be, for whatever is being carried. */
export function carryStep(town: GameState, pick: string | null, group: string[] | null, tile: { x: number; y: number }): LayoutStep | null {
  if (group) {
    const members = town.world.buildings.filter((b) => group.includes(b.instanceId));
    if (!members.length) return null;
    // the group's top corner goes to the tile
    const dx = tile.x - Math.min(...members.map((b) => b.originX));
    const dy = tile.y - Math.min(...members.map((b) => b.originY));
    return { type: 'MOVE_GROUP', buildingInstanceIds: group, dx, dy };
  }
  if (!pick) return null;
  const kept = town.stored.some((s) => s.building.instanceId === pick);
  // a pick can outlive its building: sold, or replaced by another
  if (!kept && !town.world.buildings.some((b) => b.instanceId === pick)) return null;
  const type = kept ? 'PLACE_STORED' : 'MOVE_BUILDING';
  return { type, buildingInstanceId: pick, originX: tile.x, originY: tile.y };
}
