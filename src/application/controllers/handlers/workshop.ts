/** Commands for workshop queues, jamu and the lumbung. */
import { ECONOMY, lumbungNeed, slotCost } from '@/data/balance/economy';
import { STARTER_RECIPES } from '@/data/recipes/starterRecipes';
import { connectedToWarung } from '@/domain/world/roads';
import { batchBonus, masteryOf, recordBatches, slotsOf, timeFactor } from '@/domain/production/mastery';
import { isBuilt } from '@/domain/town/construction';
import { cancelJob, collectFactoryOutput, startProduction } from '@/domain/production/production';
import { finishTimer, progressTask } from '@/domain/tugas/tugas';
import { staffed } from '@/domain/town/workers';
import { workFactor } from '@/domain/town/happiness';
import { upgradeSpeed } from '@/domain/production/upgrade';
import { millSpeed } from '@/domain/world/perks';
import { workTimeFactor } from '@/domain/store/boosters';
import { powerFactor, waterFactor } from '@/domain/town/utilities';
import type { Command, CommandResult, GameController } from '../gameController';

/** What the mine digs: these go to material storage. */
const MINED = new Set<string>(Object.values(ECONOMY.recipes).flatMap((r) => ('gives' in r ? [r.gives] : [])));

export function onStartProduction(c: GameController, command: Command<'START_PRODUCTION'>): CommandResult {
  const site = c.state.world.buildings.find((b) => b.instanceId === command.buildingInstanceId);
  if (site && !isBuilt(site, c.state.lastSimAt)) return { ok: false, error: 'UNDER_CONSTRUCTION' };
  if (site && !staffed(c.state).has(site.instanceId)) return { ok: false, error: 'NO_WORKERS' };
  const idx = c.state.factories.findIndex(
    (f) => f.buildingInstanceId === command.buildingInstanceId,
  );
  if (idx === -1) return { ok: false, error: 'FACTORY_NOT_FOUND' };

  const base = STARTER_RECIPES[command.recipeId];
  const workshop = c.state.world.buildings.find((b) => b.instanceId === command.buildingInstanceId);
  const recipe =
    base && workshop && connectedToWarung(c.state.world, workshop)
      ? { ...base, durationMs: base.durationMs * (1 - ECONOMY.roads.speed) }
      : base;
  const factory = c.state.factories[idx];
  // wood, bamboo and stone come from material storage; a short batch takes nothing
  const wanted = Object.entries(recipe?.materialInputs ?? {});
  if (wanted.some(([id, amount]) => (c.state.materials[id] ?? 0) < amount)) return { ok: false, error: 'INSUFFICIENT_INPUTS' };
  const res = startProduction(
    { ...factory, slots: slotsOf(c.state, factory) },
    recipe && { ...recipe, durationMs: Math.round(recipe.durationMs * timeFactor(c.state, factory.buildingTypeId) * upgradeSpeed(workshop) * millSpeed(c.state, factory.buildingTypeId) * workFactor(c.state) * workTimeFactor(c.state) * powerFactor(c.state) * waterFactor(c.state)) },
    c.state.inventory,
    c.state.level,
    command.timestampMs,
    c.state.level >= ECONOMY.introducedAtLevel.quality,
  );
  if (!res.ok) return { ok: false, error: res.error };

  const nextFactories = [...c.state.factories];
  nextFactories[idx] = { ...res.factory, slots: factory.slots };
  const materials = { ...c.state.materials };
  for (const [id, amount] of wanted) materials[id] -= amount;
  c.state = {
    ...c.state,
    inventory: res.inventory,
    materials,
    factories: nextFactories,
  };
  c.events.emit({
    type: 'PRODUCTION_STARTED',
    buildingInstanceId: command.buildingInstanceId,
    recipeId: command.recipeId,
  });
  c.notifyState();
  return { ok: true };
}

export function onCollectProduction(c: GameController, command: Command<'COLLECT_PRODUCTION'>): CommandResult {
  const type = c.state.factories.find((f) => f.buildingInstanceId === command.buildingInstanceId)?.buildingTypeId ?? '';
  const idx = c.state.factories.findIndex(
    (f) => f.buildingInstanceId === command.buildingInstanceId,
  );
  if (idx === -1) return { ok: false, error: 'FACTORY_NOT_FOUND' };

  const res = collectFactoryOutput(
    c.state.factories[idx],
    STARTER_RECIPES,
    c.state.inventory,
    c.state.lastSimAt,
    (n) => batchBonus(c.state, type, masteryOf(c.state, type).batches + n),
    (id) => MINED.has(id),
  );
  if (!res.ok) return { ok: false, error: res.error };

  const collectedJobs = c.state.factories[idx].jobs.length - res.factory.jobs.length;
  const nextFactories = [...c.state.factories];
  nextFactories[idx] = res.factory;
  const materials = { ...c.state.materials };
  for (const [id, qty] of Object.entries(res.materials)) materials[id] = (materials[id] ?? 0) + qty;
  c.state = {
    ...c.state,
    inventory: res.inventory,
    materials,
    factories: nextFactories,
  };
  c.grantXp(res.xpAwarded);
  c.events.emit({
    type: 'PRODUCTION_COLLECTED',
    buildingInstanceId: command.buildingInstanceId,
    collected: res.collected,
  });
  c.state = progressTask(c.state, 'goods', collectedJobs);
  c.state = recordBatches(c.state, type, collectedJobs);
  c.notifyState();
  return { ok: true };
}

export function onCancelJob(c: GameController, command: Command<'CANCEL_JOB'>): CommandResult {
  const idx = c.state.factories.findIndex(
    (f) => f.buildingInstanceId === command.buildingInstanceId,
  );
  if (idx === -1) return { ok: false, error: 'FACTORY_NOT_FOUND' };

  const res = cancelJob(
    c.state.factories[idx],
    command.index,
    STARTER_RECIPES,
    c.state.inventory,
    c.state.lastSimAt,
  );
  if (!res.ok) return { ok: false, error: res.error };

  const nextFactories = [...c.state.factories];
  nextFactories[idx] = res.factory;
  // the raw materials of the cancelled batch come back
  const cancelled = c.state.factories[idx].jobs[command.index];
  const materials = { ...c.state.materials };
  for (const [id, amount] of Object.entries(STARTER_RECIPES[cancelled?.recipeId]?.materialInputs ?? {})) materials[id] = (materials[id] ?? 0) + amount;
  c.state = { ...c.state, inventory: res.inventory, materials, factories: nextFactories };
  c.notifyState();
  return { ok: true };
}

export function onBuySlot(c: GameController, command: Command<'BUY_SLOT'>): CommandResult {
  const idx = c.state.factories.findIndex(
    (f) => f.buildingInstanceId === command.buildingInstanceId,
  );
  if (idx === -1) return { ok: false, error: 'FACTORY_NOT_FOUND' };

  const factory = c.state.factories[idx];
  // the limit is on bought slots; a mastered workshop's free one comes on top (GDD §13.6)
  if (factory.slots >= ECONOMY.queue.maxSlots) return { ok: false, error: 'MAX_SLOTS' };
  const cost = slotCost(factory.slots);
  if (c.state.currency < cost) return { ok: false, error: 'INSUFFICIENT_CURRENCY' };

  const nextFactories = [...c.state.factories];
  nextFactories[idx] = { ...factory, slots: factory.slots + 1 };
  c.state = { ...c.state, currency: c.state.currency - cost, factories: nextFactories };
  c.notifyState();
  return { ok: true };
}

export function onUseJamu(c: GameController, command: Command<'USE_JAMU'>): CommandResult {
  if (c.state.jamu < 1) return { ok: false, error: 'NO_JAMU' };
  const next = finishTimer(c.state, command.target);
  if (!next) return { ok: false, error: 'NOTHING_TO_FINISH' };
  c.state = { ...next, jamu: next.jamu - 1 };
  c.notifyState();
  return { ok: true };
}

export function onUpgradeLumbung(c: GameController, _command: Command<'UPGRADE_LUMBUNG'>): CommandResult {
  // storage grows at the lumbung: one has to stand (GDD v4 §4.4)
  if (!c.state.world.buildings.some((b) => b.definitionId === 'lumbung' && isBuilt(b, c.state.lastSimAt))) return { ok: false, error: 'NEEDS_LUMBUNG' };
  const need = lumbungNeed(c.state.inventory.capacity);
  const needed: string[] = ECONOMY.barn.materials;
  if (needed.some((id) => (c.state.materials[id] ?? 0) < need)) {
    return { ok: false, error: 'MATERIALS_SHORT' };
  }
  const materials = { ...c.state.materials };
  for (const id of needed) materials[id] -= need;
  c.state = {
    ...c.state,
    materials,
    inventory: {
      ...c.state.inventory,
      capacity: c.state.inventory.capacity + ECONOMY.barn.step,
    },
  };
  c.notifyState();
  return { ok: true };
}
