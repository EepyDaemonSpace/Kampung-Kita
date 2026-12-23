/** Everything waiting to be picked up, for the one collect button (GDD v4 §8). Pure. */
import { STARTER_RECIPES } from '@/data/recipes/starterRecipes';
import { getItemCount } from '@/domain/inventory/inventory';
import { STARTER_LIVESTOCK } from '@/domain/livestock/livestock';
import { slotsOf } from '@/domain/production/mastery';
import { isBuilt } from '@/domain/town/construction';
import { staffed } from '@/domain/town/workers';
import type { GameCommand } from '@/application/controllers/gameController';
import type { GameState } from '@/domain/world/starterWorld';

/** One command per field, pen and workshop that has something ready. */
export function readyThings(state: GameState): GameCommand[] {
  const now = state.lastSimAt;
  return [
    ...state.cropPlots.filter((p) => p.status === 'READY').map((p): GameCommand => ({ type: 'HARVEST_CROP', buildingInstanceId: p.buildingInstanceId })),
    ...state.livestock.filter((h) => h.animals.some((a) => a.status === 'READY')).map((h): GameCommand => ({ type: 'COLLECT_ANIMAL_PRODUCT', buildingInstanceId: h.buildingInstanceId })),
    ...state.factories.filter((f) => f.jobs.some((j) => j.readyAt <= now)).map((f): GameCommand => ({ type: 'COLLECT_PRODUCTION', buildingInstanceId: f.buildingInstanceId })),
  ];
}

/** What has stopped and can be set going again: hungry pens with feed, queues with room for their last recipe. */
export function restartable(state: GameState): GameCommand[] {
  const now = state.lastSimAt;
  const able = staffed(state);
  const working = (id: string) => able.has(id) && state.world.buildings.some((b) => b.instanceId === id && isBuilt(b, now));
  const feeds = state.livestock.flatMap((h): GameCommand[] => {
    const def = STARTER_LIVESTOCK[h.definitionId];
    const hungry = h.animals.some((a) => a.status === 'IDLE') && getItemCount(state.inventory, def.feedItemId) >= def.feedQuantity;
    return hungry && working(h.buildingInstanceId) ? [{ type: 'FEED_ANIMAL', buildingInstanceId: h.buildingInstanceId, timestampMs: now }] : [];
  });
  const jobs = state.factories.flatMap((f): GameCommand[] => {
    const recipe = f.lastRecipeId ? STARTER_RECIPES[f.lastRecipeId] : undefined;
    const can =
      recipe !== undefined &&
      state.level >= recipe.unlockLevel &&
      f.jobs.length < slotsOf(state, f) &&
      recipe.inputs.every((i) => getItemCount(state.inventory, i.itemId) >= i.quantity) &&
      Object.entries(recipe.materialInputs).every(([id, amount]) => (state.materials[id] ?? 0) >= amount);
    return can && working(f.buildingInstanceId) ? [{ type: 'START_PRODUCTION', buildingInstanceId: f.buildingInstanceId, recipeId: recipe.id, timestampMs: now }] : [];
  });
  return [...feeds, ...jobs];
}

