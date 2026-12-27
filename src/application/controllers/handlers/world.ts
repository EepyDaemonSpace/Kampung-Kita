import { ownedBuildings, storeBuilding } from '@/domain/world/store';
import { busyReason, removeBuilding, sellBuilding } from '@/domain/world/sell';
import { moveBuilding, moveGroup, turnBuilding, type LayoutResult } from '@/domain/world/layout';
import { landmarkLocked, prestigeLocked } from '@/domain/projects/projects';
import { perkLocked } from '@/domain/world/perks';
/** Commands for placing, moving and removing buildings, and logging. */
import { ECONOMY } from '@/data/balance/economy';
import { buildingFor, STARTER_BUILDINGS, buildCost } from '@/data/buildings/starterBuildings';
import { createEmptyPlot } from '@/domain/farming/farming';
import { createLivestockState } from '@/domain/livestock/livestock';
import { buyTool, haulGathering, haulLogs, isFertile, PATCH, patchAt, sharpenAxe, startGathering, startLogging } from '@/domain/forest/logging';
import { helperSlots } from '@/domain/trust/trust';
import { buildPlan, isBuilt, queueStart, extraBuilders } from '@/domain/town/construction';
import { needsMet, nextStage, residentsOf } from '@/domain/town/needs';
import { createFactoryState } from '@/domain/production/production';
import { populationCap } from '@/domain/town/town';
import { getFootprintCells, isCellOccupied, validatePlacement } from '@/domain/world/placement';
import type { PlacedBuilding } from '@/domain/world/types';
import { happiness, mood } from '@/domain/town/happiness';
import { canUpgrade } from '@/domain/production/upgrade';
import type { Command, CommandResult, GameController } from '../gameController';
import { railError } from '@/domain/world/rail';
import { isRail, isRoad, isSurface } from '@/domain/world/surfaces';

export function onPlaceBuilding(c: GameController, command: Command<'PLACE_BUILDING'>): CommandResult {
  // a shop decoration is placed only once it has been bought
  if (command.definitionId.startsWith('shop_') && !c.state.owned.includes(command.definitionId)) return { ok: false, error: 'LOCKED' };
  if (landmarkLocked(c.state, command.definitionId) || prestigeLocked(c.state, command.definitionId) || perkLocked(c.state, command.definitionId)) return { ok: false, error: 'LOCKED' };
  // stored buildings count too, or storing one would let a second be had
  const owned = ownedBuildings(c.state);
  const def = buildingFor(command.definitionId, owned);
  const cost = def ? buildCost(def, owned) : 0;
  if (def?.maxCount !== undefined && owned.filter((b) => b.definitionId === def.id).length >= def.maxCount) return { ok: false, error: 'MAX_COUNT_REACHED' };
  const validation = validatePlacement(
    c.state.world,
    def && { ...def, cost },
    command.originX,
    command.originY,
    c.state.currency,
    c.state.level,
    c.state.population,
  );

  if (!validation.valid || !def) {
    const error = validation.error ?? 'DEFINITION_NOT_FOUND';
    c.events.emit({ type: 'PLACEMENT_REJECTED', error });
    return { ok: false, error };
  }

  // nobody moves to a town that cannot feed or look after the people it has
  if (def.id === 'rumah' && c.state.level >= ECONOMY.needs.foodLevel && mood(happiness(c.state)) === 'unhappy') return { ok: false, error: 'TOWN_UNHAPPY' };

  if (def.id === 'rail') {
    const error = railError(c.state.world, command.originX, command.originY);
    if (error) return { ok: false, error };
  }

  const plan = buildPlan(owned, def, command.timestampMs, extraBuilders(c.state));
  const owed = Object.entries(plan.materials);
  if (owed.some(([id, amount]) => (c.state.materials[id] ?? 0) < amount)) return { ok: false, error: 'INSUFFICIENT_INPUTS' };

  const building: PlacedBuilding = {
    instanceId: `bldg_${c.state.nextInstanceSeq}`,
    definitionId: def.id,
    originX: command.originX,
    originY: command.originY,
    footprint: { ...def.footprint },
    placedAt: command.timestampMs,
    readyAt: plan.readyAt,
    level: 1,
    spent: { koin: cost, materials: plan.materials },
  };

  if (isSurface(def.id)) {
    const nextTerrain = c.state.world.terrain.map((row) => [...row]);
    nextTerrain[command.originY][command.originX] = nextTerrain[command.originY][command.originX] === 'river' ? (def.id === 'rail' ? 'rail_bridge' : 'bridge') : def.id;
  c.state = {
      ...c.state,
      currency: c.state.currency - cost,
      world: {
        ...c.state.world,
        terrain: nextTerrain,
      },
    };
    c.events.emit({
      type: 'BUILDING_PLACED',
      building,
      remainingCurrency: c.state.currency,
    });
    c.notifyState();
    return { ok: true, building };
  }

  const cropPlots =
    def.category === 'agriculture'
      ? [...c.state.cropPlots, createEmptyPlot(building.instanceId)]
      : c.state.cropPlots;

  const livestock =
    def.category === 'livestock'
      ? [
          ...c.state.livestock,
          createLivestockState(building.instanceId, def.id),
        ]
      : c.state.livestock;

  const factories =
    def.category === 'production'
      ? [
          ...c.state.factories,
          createFactoryState(building.instanceId, def.id),
        ]
      : c.state.factories;

  const populationGain =
    def.category === 'residential' ? ECONOMY.house.population : 0;

  const materials = { ...c.state.materials };
  for (const [id, amount] of owed) materials[id] -= amount;

  c.state = {
    ...c.state,
    currency: c.state.currency - cost,
    materials,
    nextInstanceSeq: c.state.nextInstanceSeq + 1,
    population: c.state.population + populationGain,
    cropPlots,
    livestock,
    factories,
    world: {
      ...c.state.world,
      buildings: [...c.state.world.buildings, building],
    },
  };

  c.events.emit({
    type: 'BUILDING_PLACED',
    building,
    remainingCurrency: c.state.currency,
  });
  c.notifyState();
  return { ok: true, building };
}

/** Queues, herds and crops are keyed by instance, so they travel along. */
function rearranged(c: GameController, result: LayoutResult): CommandResult {
  if (!result.ok) return { ok: false, error: result.error };
  c.state = { ...c.state, world: result.world };
  c.notifyState();
  return { ok: true };
}

export function onRotateBuilding(c: GameController, command: Command<'ROTATE_BUILDING'>): CommandResult {
  return rearranged(c, turnBuilding(c.state.world, command.buildingInstanceId));
}

export function onMoveBuilding(c: GameController, command: Command<'MOVE_BUILDING'>): CommandResult {
  return rearranged(c, moveBuilding(c.state.world, command.buildingInstanceId, command.originX, command.originY));
}

export function onRemoveBuilding(c: GameController, command: Command<'REMOVE_BUILDING'>): CommandResult {
  const res = removeBuilding(c.state, command.buildingInstanceId);
  if (!res.ok) return { ok: false, error: res.error };
  c.arranged = null;
  c.removal = { at: c.state.lastSimAt, state: c.state, buildingId: command.buildingInstanceId, refund: res.refund, returned: res.returned };
  c.state = res.state;
  c.notifyState();
  return { ok: true };
}

export function onMoveGroup(c: GameController, command: Command<'MOVE_GROUP'>): CommandResult {
  return rearranged(c, moveGroup(c.state.world, command.buildingInstanceIds, command.dx, command.dy));
}

/** Another building of the same kind and size on the same spot; the old one is traded in or kept (GDD v4 §4.11). */
export function onReplaceBuilding(c: GameController, command: Command<'REPLACE_BUILDING'>): CommandResult {
  const before = c.state;
  const old = before.world.buildings.find((b) => b.instanceId === command.buildingInstanceId);
  const def = STARTER_BUILDINGS[command.definitionId];
  if (!old || !def) return { ok: false, error: 'BUILDING_NOT_FOUND' };
  const sameSize = def.footprint.width * def.footprint.height === old.footprint.width * old.footprint.height;
  if (def.id === old.definitionId || def.category !== STARTER_BUILDINGS[old.definitionId]?.category || !sameSize) {
    return { ok: false, error: 'WRONG_KIND' };
  }
  const busy = busyReason(before, old.instanceId);
  if (busy) return { ok: false, error: busy };
  const gone = command.keep ? storeBuilding(before, old.instanceId) : sellBuilding(before, old.instanceId, ECONOMY.buildMode.tradeIn);
  if (!gone.ok) return { ok: false, error: gone.error };

  // the new one is bought and built like any other; refused, the old one stays
  c.state = gone.state;
  const placed = onPlaceBuilding(c, { type: 'PLACE_BUILDING', definitionId: def.id, originX: old.originX, originY: old.originY, timestampMs: command.timestampMs });
  if (!placed.ok || !placed.building) {
    c.state = before;
    return placed;
  }
  c.removal = null;
  // a traded-in building's level moves to the new one; a stored building keeps its own
  if (command.keep || old.level === 1 || !canUpgrade(placed.building)) return placed;
  const building = { ...placed.building, level: old.level };
  c.state = { ...c.state, world: { ...c.state.world, buildings: c.state.world.buildings.map((b) => (b.instanceId === building.instanceId ? building : b)) } };
  c.notifyState();
  return { ok: true, building };
}

export function onUpgradeHouse(c: GameController, command: Command<'UPGRADE_HOUSE'>): CommandResult {
  const house = c.state.world.buildings.find((b) => b.instanceId === command.buildingInstanceId);
  const stage = house?.definitionId === 'rumah' ? nextStage(house) : null;
  if (!house || !stage) return { ok: false, error: 'BUILDING_NOT_FOUND' };
  if (!isBuilt(house, c.state.lastSimAt)) return { ok: false, error: 'UNDER_CONSTRUCTION' };
  const met = needsMet(c.state.world, house, c.state.lastSimAt) as string[];
  if (stage.needs.some((need) => !met.includes(need))) return { ok: false, error: 'NEEDS_MISSING' };
  const price = Object.entries(stage.cost as Record<string, number>);
  if (price.some(([id, amount]) => (c.state.materials[id] ?? 0) < amount)) return { ok: false, error: 'INSUFFICIENT_INPUTS' };

  const gain = residentsOf({ ...house, level: house.level + 1 }) - residentsOf(house);
  if (c.state.population + gain > populationCap(c.state.world.buildings)) return { ok: false, error: 'POPULATION_LIMIT' };

  const materials = { ...c.state.materials };
  for (const [id, amount] of price) materials[id] -= amount;
  const grown = {
    ...house,
    level: house.level + 1,
    readyAt: queueStart(c.state.world.buildings, command.timestampMs, extraBuilders(c.state)) + stage.minutes * 60_000,
  };
  c.state = {
    ...c.state,
    materials,
    population: c.state.population + residentsOf(grown) - residentsOf(house),
    world: { ...c.state.world, buildings: c.state.world.buildings.map((b) => (b === house ? grown : b)) },
  };
  c.notifyState();
  return { ok: true };
}

export function onLogging(c: GameController, command: Command<'START_LOGGING' | 'HAUL_LOGS' | 'SHARPEN_AXE' | 'BUY_TOOL' | 'START_GATHERING' | 'HAUL_GATHERING'>): CommandResult {
  const res =
    command.type === 'SHARPEN_AXE'
      ? sharpenAxe(c.state)
      : command.type === 'BUY_TOOL'
        ? buyTool(c.state, command.toolId)
        : command.type === 'START_GATHERING' || command.type === 'HAUL_GATHERING'
          ? (command.type === 'START_GATHERING' ? startGathering : haulGathering)(c.state, command.timestampMs)
          : (command.type === 'START_LOGGING' ? startLogging : haulLogs)(
          c.state,
          patchAt(command.x, command.y).px,
          patchAt(command.x, command.y).py,
          command.timestampMs,
        );
  if (!res.ok) return { ok: false, error: res.error };
  c.state = res.state;
  c.notifyState();
  return { ok: true };
}

/** Build mode's Done: the whole draft as one change, one save and one undo (GDD v4 §4.11). */
export function onCommitLayout(c: GameController, command: Command<'COMMIT_LAYOUT'>): CommandResult {
  const before = c.state;
  const result = c.arrange(command.steps);
  if (!result.ok) return result;
  c.removal = null;
  // the one notify: houses earn what the new surroundings give only now
  c.notifyState();
  c.arranged = { at: before.lastSimAt, before, after: c.state };
  return { ok: true };
}

/** Puts the town back as it was. What the clock has done since to buildings still standing is kept. */
function undoLayout(c: GameController): CommandResult {
  const { at, before, after } = c.arranged!;
  const now = c.state;
  if (now.lastSimAt - at > 10_000) return { ok: false, error: 'NOTHING_TO_UNDO' };
  const merged = <T extends { buildingInstanceId: string }>(then: T[], current: T[]) =>
    then.map((old) => current.find((x) => x.buildingInstanceId === old.buildingInstanceId) ?? old);
  c.arranged = null;
  c.state = {
    ...now,
    world: before.world,
    stored: before.stored,
    helped: before.helped,
    nextInstanceSeq: before.nextInstanceSeq,
    currency: now.currency - (after.currency - before.currency),
    population: now.population - (after.population - before.population),
    materials: Object.fromEntries(Object.entries(now.materials).map(([id, n]) => [id, n - ((after.materials[id] ?? 0) - (before.materials[id] ?? 0))])),
    cropPlots: merged(before.cropPlots, now.cropPlots),
    livestock: merged(before.livestock, now.livestock),
    factories: merged(before.factories, now.factories),
  };
  c.notifyState();
  return { ok: true };
}

export function onUndoRemove(c: GameController, _command: Command<'UNDO_REMOVE'>): CommandResult {
  if (c.arranged) return undoLayout(c);
  const last = c.removal;
  if (!last || c.state.lastSimAt - last.at > 10_000) return { ok: false, error: 'NOTHING_TO_UNDO' };
  const building = last.state.world.buildings.find((b) => b.instanceId === last.buildingId)!;
  const taken = getFootprintCells(building.originX, building.originY, building.footprint.width, building.footprint.height);
  if (taken.some((cell) => isCellOccupied(c.state.world.buildings, cell.x, cell.y))) return { ok: false, error: 'COLLISION' };
  if (c.state.currency < last.refund) return { ok: false, error: 'INSUFFICIENT_CURRENCY' };
  const returned = Object.entries(last.returned);
  if (returned.some(([id, amount]) => (c.state.materials[id] ?? 0) < amount)) return { ok: false, error: 'INSUFFICIENT_INPUTS' };
  // another may have been built, or people may have moved in, since the removal
  const count = (list: PlacedBuilding[]) => list.filter((b) => b.definitionId === building.definitionId).length;
  const max = buildingFor(building.definitionId, c.state.world.buildings)?.maxCount;
  if (max !== undefined && count(c.state.world.buildings) >= Math.max(max, count(last.state.world.buildings))) {
    return { ok: false, error: 'MAX_COUNT_REACHED' };
  }
  const residents = STARTER_BUILDINGS[building.definitionId]?.category === 'residential' ? residentsOf(building) : 0;
  if (residents && c.state.population + residents > Math.max(populationCap(c.state.world.buildings), last.state.population)) {
    return { ok: false, error: 'POPULATION_LIMIT' };
  }
  const helpedAgain = last.state.helped.includes(last.buildingId) && c.state.helped.length < helperSlots(c.state);

  const mine = <T extends { buildingInstanceId: string }>(list: T[]) => list.filter((x) => x.buildingInstanceId === last.buildingId);
  c.removal = null;
  c.state = {
    ...c.state,
    currency: c.state.currency - last.refund,
    population: c.state.population + residents,
    materials: returned.reduce((m, [id, amount]) => ({ ...m, [id]: m[id] - amount }), c.state.materials),
    helped: helpedAgain ? [...c.state.helped, last.buildingId] : c.state.helped,
    cropPlots: [...c.state.cropPlots, ...mine(last.state.cropPlots)],
    livestock: [...c.state.livestock, ...mine(last.state.livestock)],
    factories: [...c.state.factories, ...mine(last.state.factories)],
    world: { ...c.state.world, buildings: [...c.state.world.buildings, building] },
  };
  c.notifyState();
  return { ok: true };
}

/** Spare building materials go for a little koin, so a pile never just sits. */
export function onSellMaterial(c: GameController, command: Command<'SELL_MATERIAL'>): CommandResult {
  const price = (ECONOMY.materialPrices as Record<string, number>)[command.materialId];
  const have = c.state.materials[command.materialId] ?? 0;
  if (!price || !Number.isInteger(command.quantity) || command.quantity < 1 || command.quantity > have) return { ok: false, error: 'INSUFFICIENT_QUANTITY' };
  c.state = {
    ...c.state,
    currency: c.state.currency + price * command.quantity,
    materials: { ...c.state.materials, [command.materialId]: have - command.quantity },
  };
  c.notifyState();
  return { ok: true };
}

/** Fertile ground becomes plain grass, one tile or many; only empty ground can be cleared, and all of them or none. */
export function onClearSoil(c: GameController, command: Command<'CLEAR_SOIL'>): CommandResult {
  const terrain = c.state.world.terrain.map((row) => [...row]);
  for (const { x, y } of command.cells) {
    const built = c.state.world.buildings.some(
      (b) => x >= b.originX && x < b.originX + b.footprint.width && y >= b.originY && y < b.originY + b.footprint.height,
    );
    if (terrain[y]?.[x] !== 'fertile' || built) return { ok: false, error: 'NOT_FERTILE' };
    // shortcut: a road laid here and lifted again brings the rich soil back; store cleared cells if that matters
    terrain[y][x] = 'grass';
  }
  c.state = { ...c.state, world: { ...c.state.world, terrain } };
  c.notifyState();
  return { ok: true };
}

export function onRemoveRoad(c: GameController, command: Command<'REMOVE_ROAD'>): CommandResult {
  const laid = c.state.world.terrain[command.y]?.[command.x];
  if (laid !== 'river' && !isRail(laid) && !isRoad(laid)) return { ok: false, error: 'NOT_A_ROAD' };
  const { px, py } = patchAt(command.x, command.y);
  const camp = ECONOMY.founding.camp / PATCH;
  const terrain = c.state.world.terrain.map((row) => [...row]);
  // rich soil that logging found is still there under the road
  const ground = (px >= camp || py >= camp) && isFertile(c.state.orderSeed, px, py) ? 'fertile' : 'grass';
  // a lifted bridge leaves its river; which road built it is not kept, so it pays back as the village road
  terrain[command.y][command.x] = laid === 'bridge' || laid === 'rail_bridge' ? 'river' : ground;
  c.state = {
    ...c.state,
    currency: c.state.currency + Math.floor(ECONOMY.buildings[laid === 'rail_bridge' ? 'rail' : laid !== 'bridge' && isSurface(laid!) ? laid : 'road'].cost * 0.5),
    world: { ...c.state.world, terrain },
  };
  c.notifyState();
  return { ok: true };
}
