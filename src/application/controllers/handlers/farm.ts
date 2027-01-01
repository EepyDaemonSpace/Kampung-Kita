/** Commands for fields, animals and selling. */
import { ECONOMY } from '@/data/balance/economy';
import { STARTER_CROPS } from '@/data/crops/starterCrops';
import { harvestCrop, plantCrop } from '@/domain/farming/farming';
import { collectHerd, feedHerd, STARTER_LIVESTOCK } from '@/domain/livestock/livestock';
import { planting, sellPay, soilMatters } from '@/domain/season/fieldRules';
import { baseId } from '@/domain/inventory/inventory';
import { recordSale } from '@/domain/market/prices';
import { isWatered } from '@/domain/town/bonuses';
import { isBuilt } from '@/domain/town/construction';
import { addItems } from '@/domain/inventory/inventory';
import { random } from '@/domain/orders/orders';
import { removeItems } from '@/domain/inventory/inventory';
import { progressTask } from '@/domain/tugas/tugas';
import { upgradeSpeed } from '@/domain/production/upgrade';
import { pondFish } from '@/domain/world/perks';
import { staffed } from '@/domain/town/workers';
import { cropTimeFactor } from '@/domain/store/boosters';
import { cropCycleFactor, nightExtra } from '@/domain/daylight/cycle';
import { cropWeatherFactor } from '@/domain/weather/weather';
import { harvestCareXp } from '@/domain/farming/care';
import type { Command, CommandResult, GameController } from '../gameController';

export function onPlantCrop(c: GameController, command: Command<'PLANT_CROP'>): CommandResult {
  const plotIdx = c.state.cropPlots.findIndex(
    (p) => p.buildingInstanceId === command.buildingInstanceId,
  );
  if (plotIdx === -1) return { ok: false, error: 'PLOT_NOT_FOUND' };

  const crop = STARTER_CROPS[command.cropId];
  const res = plantCrop(
    c.state.cropPlots[plotIdx],
    crop && { ...crop, growthDurationMs: Math.round(crop.growthDurationMs * cropTimeFactor(c.state) * cropCycleFactor(c.state, command.timestampMs) * cropWeatherFactor(command.timestampMs)) },
    c.state.currency,
    c.state.level,
    command.timestampMs,
  );
  if (!res.ok) return { ok: false, error: res.error };

  const old = c.state.cropPlots[plotIdx];
  const site = c.state.world.buildings.find((b) => b.instanceId === old.buildingInstanceId);
  const { soil, units, useCompost, special } = planting(c.state, old, site, crop!.id, Boolean(command.compost));

  const nextPlots = [...c.state.cropPlots];
  nextPlots[plotIdx] = { ...res.plot, soil: soilMatters(c.state) ? soil : old.soil, lastCrop: crop!.id, units, special: special || undefined };
  c.state = {
    ...c.state,
    currency: c.state.currency - res.costCharged,
    compost: c.state.compost - (useCompost ? 1 : 0),
    cropPlots: nextPlots,
  };
  c.events.emit({
    type: 'CROP_PLANTED',
    buildingInstanceId: command.buildingInstanceId,
    cropId: command.cropId,
  });
  c.notifyState();
  return { ok: true };
}

export function onHarvestCrop(c: GameController, command: Command<'HARVEST_CROP'>): CommandResult {
  const plotIdx = c.state.cropPlots.findIndex(
    (p) => p.buildingInstanceId === command.buildingInstanceId,
  );
  if (plotIdx === -1) return { ok: false, error: 'PLOT_NOT_FOUND' };

  const plot = c.state.cropPlots[plotIdx];
  const crop = plot.cropId ? STARTER_CROPS[plot.cropId] : undefined;
  const res = harvestCrop(plot, crop, c.state.inventory);
  if (!res.ok) return { ok: false, error: res.error };
  const field = c.state.world.buildings.find((b) => b.instanceId === plot.buildingInstanceId);
  let xpAwarded = harvestCareXp(c.state, res.xpAwarded, c.state.orderSeed ^ (plot.plantedAt ?? 0) ^ ((field?.originX ?? 0) * 977 + (field?.originY ?? 0) * 131));
  if (field && res.harvestedItemId && isWatered(c.state.world, field) && random(c.state.orderSeed ^ (plot.plantedAt ?? 0) ^ field.originX * 131 ^ field.originY)() < ECONOMY.town.wateredField.chance) {
    const extra = addItems(res.inventory, res.harvestedItemId, 1);
    if (extra.ok) {
      res.inventory = extra.inventory;
      res.harvestedQuantity = (res.harvestedQuantity ?? 0) + 1;
      xpAwarded += crop!.xpReward;
    }
  }

  const nextPlots = [...c.state.cropPlots];
  nextPlots[plotIdx] = res.plot;
  c.state = {
    ...c.state,
    inventory: res.inventory,
    cropPlots: nextPlots,
  };
  c.grantXp(xpAwarded);
  if (res.harvestedItemId && res.harvestedQuantity) {
    c.events.emit({
      type: 'CROP_HARVESTED',
      buildingInstanceId: command.buildingInstanceId,
      itemId: res.harvestedItemId,
      quantity: res.harvestedQuantity,
    });
  }
  c.state = progressTask(c.state, 'harvest', 1);
  c.notifyState();
  return { ok: true };
}

export function onPlantMany(c: GameController, command: Command<'PLANT_MANY'>): CommandResult {
  return c.each(command.buildingInstanceIds, (buildingInstanceId) =>
    c.dispatch({
      type: 'PLANT_CROP',
      buildingInstanceId,
      cropId: command.cropId,
      compost: command.compost,
      timestampMs: command.timestampMs,
    }),
  );
}

export function onHarvestMany(c: GameController, command: Command<'HARVEST_MANY'>): CommandResult {
  return c.each(command.buildingInstanceIds, (buildingInstanceId) =>
    c.dispatch({ type: 'HARVEST_CROP', buildingInstanceId }),
  );
}

export function onSellItem(c: GameController, command: Command<'SELL_ITEM'>): CommandResult {
  const res = removeItems(c.state.inventory, command.itemId, command.quantity);
  if (!res.ok) return { ok: false, error: res.error };
  c.state = {
    ...c.state,
    inventory: res.inventory,
    currency: c.state.currency + sellPay(c.state, command.itemId, command.quantity),
  };
  c.state = recordSale(c.state, baseId(command.itemId), command.quantity);
  c.notifyState();
  return { ok: true };
}

export function onFeedAnimal(c: GameController, command: Command<'FEED_ANIMAL'>): CommandResult {
  const site = c.state.world.buildings.find((b) => b.instanceId === command.buildingInstanceId);
  if (site && !isBuilt(site, c.state.lastSimAt)) return { ok: false, error: 'UNDER_CONSTRUCTION' };
  if (site && !staffed(c.state).has(site.instanceId)) return { ok: false, error: 'NO_WORKERS' };
  const idx = c.state.livestock.findIndex(
    (l) => l.buildingInstanceId === command.buildingInstanceId,
  );
  if (idx === -1) return { ok: false, error: 'LIVESTOCK_NOT_FOUND' };

  const ls = c.state.livestock[idx];
  const def = STARTER_LIVESTOCK[ls.definitionId];
  // a pen grown by upgrades has its animals work faster
  const res = feedHerd(ls, { ...def, durationMs: Math.round(def.durationMs * upgradeSpeed(site)) }, c.state.inventory, command.timestampMs);
  if (!res.ok) return { ok: false, error: res.error };

  const nextLivestock = [...c.state.livestock];
  nextLivestock[idx] = res.livestock;
  c.state = {
    ...c.state,
    inventory: res.inventory,
    livestock: nextLivestock,
  };
  c.notifyState();
  return { ok: true };
}

export function onCollectAnimalProduct(c: GameController, command: Command<'COLLECT_ANIMAL_PRODUCT'>): CommandResult {
  const idx = c.state.livestock.findIndex(
    (l) => l.buildingInstanceId === command.buildingInstanceId,
  );
  if (idx === -1) return { ok: false, error: 'LIVESTOCK_NOT_FOUND' };

  const ls = c.state.livestock[idx];
  const def = STARTER_LIVESTOCK[ls.definitionId];
  const res = collectHerd(ls, def, c.state.inventory);
  if (!res.ok) return { ok: false, error: res.error };

  const nextLivestock = [...c.state.livestock];
  nextLivestock[idx] = res.livestock;
  const gathered =
    res.livestock.animals.filter((a) => a.status === 'IDLE').length -
    ls.animals.filter((a) => a.status === 'IDLE').length;
  // fish bite at night; a full lumbung simply leaves the extra one in the water
  const bonus = nightExtra(c.state, def.productItemId) + pondFish(c.state, def.productItemId);
  const extra = bonus > 0 && gathered > 0 ? addItems(res.inventory, def.productItemId, bonus) : null;
  c.state = {
    ...c.state,
    inventory: extra?.ok ? extra.inventory : res.inventory,
    livestock: nextLivestock,
    currency: c.state.currency + (def.tickets ?? 0) * gathered,
  };
  c.grantXp(res.xpAwarded);
  c.state = progressTask(c.state, 'animals', gathered);
  // every couple of animal products leave one compost behind
  if (c.state.level >= ECONOMY.introducedAtLevel.compost) {
    const manure = c.state.manure + gathered;
    const made = Math.floor(manure / ECONOMY.soil.productsPerCompost);
    c.state = { ...c.state, manure: manure % ECONOMY.soil.productsPerCompost, compost: c.state.compost + made };
  }
  c.notifyState();
  return { ok: true };
}
