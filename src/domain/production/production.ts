import type { RecipeDefinition } from '@/data/recipes/starterRecipes';
import { addItems, STAR, takeGoods, type InventoryState } from '@/domain/inventory/inventory';

export interface ProductionJob {
  recipeId: string;
  startedAt: number;
  readyAt: number;
  /** Made from starred inputs only, so it comes out starred. */
  special?: boolean;
  /** Starred units this job took, handed back as such if it is cancelled. */
  usedSpecial?: Record<string, number>;
}

/**
 * A workshop's queue (GDD v3 §4.3). Jobs run one after another and a finished job keeps its
 * slot until collected, so readiness is simply `readyAt <= now`.
 */
export interface FactoryState {
  buildingInstanceId: string;
  buildingTypeId: string;
  slots: number;
  jobs: ProductionJob[];
  /** Offered again in one tap. */
  lastRecipeId?: string;
}

export type ProductionError =
  | 'RECIPE_NOT_FOUND'
  | 'WRONG_BUILDING_TYPE'
  | 'LOCKED'
  | 'QUEUE_FULL'
  | 'INSUFFICIENT_INPUTS'
  | 'NO_OUTPUT_READY'
  | 'CAPACITY_EXCEEDED'
  | 'JOB_NOT_FOUND'
  | 'JOB_STARTED';

interface Result {
  ok: boolean;
  factory: FactoryState;
  inventory: InventoryState;
  error?: ProductionError;
}

export function createFactoryState(
  buildingInstanceId: string,
  buildingTypeId: string,
  slots = 2,
): FactoryState {
  return { buildingInstanceId, buildingTypeId, slots, jobs: [] };
}

export function startProduction(
  factory: FactoryState,
  recipe: RecipeDefinition | undefined,
  inventory: InventoryState,
  playerLevel: number,
  nowMs: number,
  quality = false,
): Result {
  const fail = (error: ProductionError): Result => ({ ok: false, factory, inventory, error });
  if (!recipe) return fail('RECIPE_NOT_FOUND');
  if (factory.buildingTypeId !== recipe.buildingTypeId) return fail('WRONG_BUILDING_TYPE');
  if (playerLevel < recipe.unlockLevel) return fail('LOCKED');
  if (factory.jobs.length >= factory.slots) return fail('QUEUE_FULL');

  // Inputs are taken atomically when the job is queued.
  let next = inventory;
  const usedSpecial: Record<string, number> = {};
  let allSpecial = recipe.inputs.length > 0;
  for (const input of recipe.inputs) {
    const taken = takeGoods(next, input.itemId, input.quantity);
    if (!taken) return fail('INSUFFICIENT_INPUTS');
    next = taken.inventory;
    if (taken.specialUsed) usedSpecial[input.itemId] = taken.specialUsed;
    if (taken.specialUsed < input.quantity) allSpecial = false;
  }

  const startedAt = Math.max(nowMs, factory.jobs.at(-1)?.readyAt ?? nowMs);
  const job: ProductionJob = { recipeId: recipe.id, startedAt, readyAt: startedAt + recipe.durationMs };
  if (quality && allSpecial) job.special = true;
  if (Object.keys(usedSpecial).length) job.usedSpecial = usedSpecial;
  return { ok: true, factory: { ...factory, jobs: [...factory.jobs, job], lastRecipeId: recipe.id }, inventory: next };
}

/** How many jobs finished in (fromMs, toMs]. */
export function jobsFinished(factory: FactoryState, fromMs: number, toMs: number): number {
  return factory.jobs.filter((j) => j.readyAt > fromMs && j.readyAt <= toMs).length;
}

/** Takes every finished job that fits in the lumbung; the rest stay in their slots. */
export function collectFactoryOutput(
  factory: FactoryState,
  recipes: Record<string, RecipeDefinition>,
  inventory: InventoryState,
  nowMs: number,
  /** What the n-th batch collected in this call gets on top, from mastery. */
  bonus: (n: number) => { extra: number; special: boolean } = () => ({ extra: 0, special: false }),
  /** Outputs that are materials: they go to material storage, which has no limit. */
  isMaterial: (itemId: string) => boolean = () => false,
): Result & { collected: Record<string, number>; xpAwarded: number; materials: Record<string, number> } {
  let next = inventory;
  let xpAwarded = 0;
  let finished = 0;
  let taken = 0;
  const collected: Record<string, number> = {};
  const materials: Record<string, number> = {};

  const jobs = factory.jobs.filter((job) => {
    const recipe = recipes[job.recipeId];
    if (!recipe) return false; // a recipe that no longer exists just frees its slot
    if (job.readyAt > nowMs) return true;
    finished += 1;
    let tried = next;
    const { extra, special } = bonus(taken + 1);
    const outputs = recipe.outputs.map((out, i) => ({
      itemId: (job.special || special) && !isMaterial(out.itemId) ? out.itemId + STAR : out.itemId,
      quantity: out.quantity + (i === 0 ? extra : 0),
    }));
    for (const out of outputs) {
      if (isMaterial(out.itemId)) continue;
      const added = addItems(tried, out.itemId, out.quantity);
      if (!added.ok) return true;
      tried = added.inventory;
    }
    next = tried;
    taken += 1;
    xpAwarded += recipe.xpReward;
    for (const out of outputs) {
      collected[out.itemId] = (collected[out.itemId] ?? 0) + out.quantity;
      if (isMaterial(out.itemId)) materials[out.itemId] = (materials[out.itemId] ?? 0) + out.quantity;
    }
    return false;
  });

  if (jobs.length === factory.jobs.length) {
    const error = finished > 0 ? 'CAPACITY_EXCEEDED' : 'NO_OUTPUT_READY';
    return { ok: false, factory, inventory, collected, materials: {}, xpAwarded: 0, error };
  }
  return { ok: true, factory: { ...factory, jobs }, inventory: next, collected, materials, xpAwarded };
}

/** Removes a job that has not started and hands its inputs back. */
export function cancelJob(
  factory: FactoryState,
  index: number,
  recipes: Record<string, RecipeDefinition>,
  inventory: InventoryState,
  nowMs: number,
): Result {
  const fail = (error: ProductionError): Result => ({ ok: false, factory, inventory, error });
  const job = factory.jobs[index];
  if (!job) return fail('JOB_NOT_FOUND');
  // A job waits only while the one before it is still running.
  if (index === 0 || factory.jobs[index - 1].readyAt <= nowMs) return fail('JOB_STARTED');

  let next = inventory;
  for (const input of recipes[job.recipeId]?.inputs ?? []) {
    const starred = job.usedSpecial?.[input.itemId] ?? 0;
    if (starred) {
      const back = addItems(next, input.itemId + STAR, starred);
      if (!back.ok) return { ok: false, factory, inventory, error: 'CAPACITY_EXCEEDED' };
      next = back.inventory;
    }
    if (input.quantity === starred) continue;
    const added = addItems(next, input.itemId, input.quantity - starred);
    if (!added.ok) return fail('CAPACITY_EXCEEDED');
    next = added.inventory;
  }

  const jobs = factory.jobs.slice(0, index);
  for (const later of factory.jobs.slice(index + 1)) {
    const startedAt = Math.max(nowMs, jobs.at(-1)!.readyAt);
    jobs.push({ ...later, startedAt, readyAt: startedAt + (later.readyAt - later.startedAt) });
  }
  return { ok: true, factory: { ...factory, jobs }, inventory: next };
}
