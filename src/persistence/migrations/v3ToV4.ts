import { ECONOMY, LEVEL_XP } from '@/data/balance/economy';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import { createLivestockState, type Animal } from '@/domain/livestock/livestock';

/*
 * v3 -> v4 (GDD v3 §11): the old town moves to the new names. Anything with no equivalent is
 * paid out in koin, and unfinished work is handed over finished, so nothing vanishes silently.
 */

const GOODS: Record<string, string> = {
  rice: 'padi',
  corn: 'jagung',
  chili: 'cabai',
  cassava: 'singkong',
  eggs: 'telur',
  milk: 'susu',
  packaged_rice: 'beras',
  cassava_chips: 'keripik_singkong',
  flour: 'tepung_beras',
  bread: 'roti',
  animal_feed: 'pakan_ayam',
  prepared_meal: 'nasi_goreng',
};
const WHEAT_PRICE = 6;

const BUILDINGS: Record<string, string> = {
  starter_house: 'rumah',
  rice_field: 'sawah',
  chicken_coop: 'kandang_ayam',
  cow_shed: 'kandang_sapi',
  rice_mill: 'penggilingan',
  feed_mill: 'pabrik_pakan',
  bakery: 'dapur_jajanan',
  snack_workshop: 'dapur_keripik',
  food_workshop: 'warung_masak',
  warung: 'warung',
  civic_hall: 'balai_desa',
  storage: 'lumbung',
  road: 'road',
  deco_tree: 'deco_tree',
  deco_lamp: 'deco_lamp',
  deco_bush: 'deco_bush',
  deco_tree_banana: 'deco_tree_banana',
  deco_tree_bamboo: 'deco_tree_bamboo',
};
/** Buildings that are gone, refunded at what they cost in v3. */
const REFUNDS: Record<string, number> = { flour_mill: 280, market_stall: 350 };

/** What each v3 recipe made, for jobs that had not finished. */
const OLD_RECIPES: Record<string, [string, number]> = {
  package_rice: ['beras', 2],
  bulk_package_rice: ['beras', 4],
  mill_flour: ['tepung_beras', 2],
  make_feed: ['pakan_ayam', 3],
  bake_bread: ['roti', 2],
  bake_egg_bread: ['roti', 3],
  make_cassava_chips: ['keripik_singkong', 2],
  make_spicy_chips: ['keripik_singkong', 3],
  cook_rice_meal: ['nasi_goreng', 2],
  cook_milk_porridge: ['nasi_goreng', 2],
};

/* eslint-disable @typescript-eslint/no-explicit-any -- old save shapes are untyped; Zod checks the result */
export function migrateStateV3ToV4(state: any, savedAt: number): unknown {
  if (!state?.world?.buildings || !state.inventory?.items) return state; // let Zod reject it
  let currency: number = state.currency;
  const items: Record<string, number> = {};

  const store = (oldId: string, qty: number) => {
    if (qty <= 0) return;
    if (oldId === 'wheat') {
      currency += qty * WHEAT_PRICE;
      return;
    }
    const id = GOODS[oldId] ?? (Object.values(GOODS).includes(oldId) ? oldId : undefined);
    if (!id) {
      console.warn(`Save migration: dropped unknown good "${oldId}" x${qty}`);
      return;
    }
    items[id] = (items[id] ?? 0) + qty;
  };
  const storeAll = (bag: Record<string, number> = {}) =>
    Object.entries(bag).forEach(([id, qty]) => store(id, qty));

  storeAll(state.inventory.items);
  for (const shop of state.businesses ?? []) storeAll(shop.inventory?.items);
  for (const factory of state.factories ?? []) {
    storeAll(factory.outputBuffer?.items);
    for (const job of [factory.activeJob, factory.queuedJob]) {
      const made = job && OLD_RECIPES[job.recipeId];
      if (made) store(made[0], made[1]);
    }
  }

  let seq: number = state.nextInstanceSeq;
  const buildings: any[] = [];
  const extraFields: string[] = [];
  for (const old of state.world.buildings) {
    const definitionId = BUILDINGS[old.definitionId];
    if (!definitionId) {
      currency += REFUNDS[old.definitionId] ?? 0;
      if (!(old.definitionId in REFUNDS)) {
        console.warn(`Save migration: dropped unknown building "${old.definitionId}"`);
      }
      continue;
    }
    const footprint = { ...STARTER_BUILDINGS[definitionId].footprint };
    buildings.push({ ...old, definitionId, footprint });
    if (definitionId === 'sawah') {
      // A 2x2 rice field becomes four 1x1 sawah on the same ground.
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 1]]) {
        const instanceId = `bldg_${seq++}`;
        extraFields.push(instanceId);
        buildings.push({ ...old, instanceId, definitionId, footprint, originX: old.originX + dx, originY: old.originY + dy });
      }
    }
  }
  const kept = new Set(buildings.map((b) => b.instanceId));

  const cropPlots = [
    ...(state.cropPlots ?? []).map((plot: any) => {
      if (plot.cropId === 'wheat') {
        currency += 2 * WHEAT_PRICE; // the harvest that was on its way
        return { buildingInstanceId: plot.buildingInstanceId, status: 'EMPTY' };
      }
      return plot.cropId ? { ...plot, cropId: GOODS[plot.cropId] ?? plot.cropId } : plot;
    }),
    ...extraFields.map((buildingInstanceId) => ({ buildingInstanceId, status: 'EMPTY' })),
  ].filter((p: any) => kept.has(p.buildingInstanceId));

  const livestock = (state.livestock ?? [])
    .filter((l: any) => kept.has(l.buildingInstanceId))
    .map((l: any) => {
      const herd = createLivestockState(l.buildingInstanceId, BUILDINGS[l.definitionId]);
      const first: Animal = { status: l.status, startedAt: l.startedAt, readyAt: l.readyAt };
      return { ...herd, animals: [first, ...herd.animals.slice(1)] };
    });

  const workshops = new Set(Object.keys(ECONOMY.workshops));
  const factories = buildings
    .filter((b) => workshops.has(b.definitionId))
    .map((b) => ({
      buildingInstanceId: b.instanceId,
      buildingTypeId: b.definitionId,
      slots: ECONOMY.queue.startSlots,
      jobs: [],
    }));

  const level = Math.min(state.level ?? 1, 3);
  const houses = buildings.filter((b) => b.definitionId === 'rumah').length;
  const used = Object.values(items).reduce((a, b) => a + b, 0);
  const { businesses, happiness, housingCapacity, lastEconomyTickAt, ...rest } = state;

  return {
    ...rest,
    world: { ...state.world, buildings },
    currency,
    level,
    xp: LEVEL_XP[level - 1],
    population: ECONOMY.start.population * Math.max(1, houses),
    inventory: { capacity: Math.max(state.inventory.capacity, used), items },
    cropPlots,
    livestock,
    factories,
    materials: {},
    train: null,
    market: { day: 0, offers: [] },
    tasks: { day: 0, list: [] },
    jamu: 0,
    orders: [],
    orderSeed: Math.abs(Math.trunc(savedAt)) % 2_147_483_647,
    orderSeq: 1,
    nextInstanceSeq: seq,
  };
}
