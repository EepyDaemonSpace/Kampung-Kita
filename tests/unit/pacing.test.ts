import { patchBlocker } from '@/domain/forest/logging';
import { describe, expect, it } from 'vitest';
import { GameController, type GameCommand } from '@/application/controllers/gameController';
import { ECONOMY } from '@/data/balance/economy';
import { STARTER_CROPS } from '@/data/crops/starterCrops';
import { STARTER_RECIPES } from '@/data/recipes/starterRecipes';
import { STARTER_LIVESTOCK } from '@/domain/livestock/livestock';
import { buildingFor, STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import { getItemCount, getUsedCapacity } from '@/domain/inventory/inventory';
import { validatePlacement } from '@/domain/world/placement';
import { foodNow } from '@/domain/town/happiness';
import type { GameState } from '@/domain/world/starterWorld';
import { offersFor } from '@/domain/contracts/contracts';
import { planting, sellPay } from '@/domain/season/fieldRules';
import { townState as createInitialGameState } from '../fixtures/town';

/*
 * Two bots play through the real controller with a fake clock (GDD v3 §12, v3.5 §13). The plain
 * one is a floor: it repeats crops and dumps its biggest pile. The planner rotates its fields, sells
 * what still pays, takes contracts and picks specialities. Planning has to be worth it.
 */
const MIN = 60_000;
const HOUR = 60 * MIN;
const CHECK_INS = [7, 10, 12, 15, 18, 21];

function createBot(smart = false, spender = false) {
  let now = 7 * HOUR;
  // the spender has all the Kepeng it wants: it buys everything, every day
  // no free workers: the test town's hundred would hide the limit a real town lives under
  const c = new GameController({ ...createInitialGameState(now), grantedWorkers: 0, ...(spender ? { kepeng: 1_000_000 } : {}) });
  const s = () => c.getState();
  let actions = 0;
  let earned = 0;
  const run = (cmd: GameCommand) => {
    const before = s().currency;
    const ok = c.dispatch(cmd).ok;
    earned += Math.max(0, s().currency - before);
    if (ok) actions += 1;
    return ok;
  };
  const have = (id: string) => getItemCount(s().inventory, id);
  const owns = (id: string) => s().world.buildings.filter((b) => b.definitionId === id).length;

  function build(id: string): boolean {
    const def = buildingFor(id, s().world.buildings)!;
    const { world, currency, level, population } = s();
    for (let y = 0; y < world.height; y++) {
      for (let x = 0; x < world.width; x++) {
        if (!world.unlockedCells[y][x]) continue;
        if (validatePlacement(world, def, x, y, currency, level, population).valid) {
          return run({ type: 'PLACE_BUILDING', definitionId: id, originX: x, originY: y, timestampMs: now });
        }
      }
    }
    return false;
  }

  /** How many of a good the board and the owned buildings would like to have. */
  function wanted(id: string): number {
    let n = 0;
    for (const o of s().orders) for (const l of o.lines) if (l.itemId === id) n += l.quantity;
    for (const w of s().train?.wagons ?? []) if (w.itemId === id && !w.loaded) n += w.quantity;
    for (const f of s().factories) {
      for (const r of Object.values(STARTER_RECIPES)) {
        if (r.buildingTypeId !== f.buildingTypeId || r.unlockLevel > s().level) continue;
        n += (r.inputs.find((i) => i.itemId === id)?.quantity ?? 0) * f.slots;
      }
    }
    for (const herd of s().livestock) {
      const pen = STARTER_LIVESTOCK[herd.definitionId];
      if (pen.feedItemId === id) n += herd.animals.length * pen.feedQuantity * 2;
    }
    return n;
  }

  function checkIn(): number {
    actions = 0;
    c.dispatch({ type: 'ADVANCE_TIME', nowMs: now });
    // keep the town fed and collect what it pays
    run({ type: 'COLLECT_TAX' });
    for (const [itemId, qty] of Object.entries(s().inventory.items).sort((a, b) => b[1] - a[1])) {
      if (foodNow(s() as GameState) >= 70) break;
      run({ type: 'FEED_TOWN', itemId, quantity: Math.max(1, Math.ceil(qty / 2)) });
    }
    if (spender) {
      run({ type: 'BUY_CREW' });
      for (const id of Object.keys(ECONOMY.store.items)) run({ type: 'BUY_ITEM', id });
      while (run({ type: 'BUY_JAMU' }));
      for (const id of Object.keys(ECONOMY.boosters) as Array<keyof typeof ECONOMY.boosters>) while (run({ type: 'BUY_BOOST', id }));
      run({ type: 'BUY_BUILDER' });
      while (run({ type: 'BUY_STORAGE' }));
    }
    // every player spends jamu: on the train first, then on whatever is growing or being made
    for (const target of [
      { kind: 'train' as const },
      ...s().factories.map((f) => ({ kind: 'workshop' as const, buildingInstanceId: f.buildingInstanceId })),
      ...s().cropPlots.map((p) => ({ kind: 'field' as const, buildingInstanceId: p.buildingInstanceId })),
    ]) {
      if (s().jamu > 0) run({ type: 'USE_JAMU', target });
    }

    run({ type: 'HARVEST_MANY', buildingInstanceIds: s().cropPlots.filter((p) => p.status === 'READY').map((p) => p.buildingInstanceId) });
    for (const h of s().livestock) run({ type: 'COLLECT_ANIMAL_PRODUCT', buildingInstanceId: h.buildingInstanceId });
    for (const f of s().factories) run({ type: 'COLLECT_PRODUCTION', buildingInstanceId: f.buildingInstanceId });
    for (const o of s().orders) run({ type: 'COMPLETE_ORDER', orderId: o.id });
    if (smart) {
      for (const offer of offersFor(s())) run({ type: 'ACCEPT_CONTRACT', id: offer.id });
      for (const contract of s().contracts) run({ type: 'DELIVER_CONTRACT', id: contract.id, quantity: contract.units });
      for (const type of Object.keys(s().mastery)) if (!s().mastery[type].speciality) run({ type: 'CHOOSE_SPECIALITY', workshopType: type, speciality: 'banyak' });
    }

    // Train, market and storage.
    run({ type: 'UNLOAD_TRAIN' });
    s().train?.wagons.forEach((_, index) => run({ type: 'LOAD_WAGON', index, timestampMs: now }));
    s().market.offers.forEach((offer, index) => {
      if (offer.kind === 'sell' || s().currency > 2000) run({ type: 'TAKE_OFFER', index });
    });
    run({ type: 'UPGRADE_LUMBUNG' });

    // Make room like a person would: sell the biggest piles until there is space to work.
    while (getUsedCapacity(s().inventory) > s().inventory.capacity * 0.6) {
      // the planner sells where the price still holds, a few of each; the plain bot dumps its biggest pile
      const worth = ([id, qty]: [string, number]) => (smart ? sellPay(s(), id, Math.min(qty, 5)) / Math.min(qty, 5) : qty);
      const [id, qty] = Object.entries(s().inventory.items).sort((a, b) => worth(b) - worth(a))[0];
      if (!run({ type: 'SELL_ITEM', itemId: id, quantity: smart ? Math.min(qty, 5) : Math.ceil(qty / 2) })) break;
    }

    // Log new land: haul what is felled, then send the woodcutter to the next patch.
    for (const job of [...s().logging]) {
      const [px, py] = job.patch.split(',').map(Number);
      run({ type: 'HAUL_LOGS', x: px * 2, y: py * 2, timestampMs: now });
    }
    for (let py = 0; py < 12 && s().logging.length === 0; py++) {
      for (let px = 0; px < 12; px++) {
        if (patchBlocker(s(), px, py) === null && run({ type: 'START_LOGGING', x: px * 2, y: py * 2, timestampMs: now })) break;
      }
    }
    // add room for people as soon as it unlocks
    for (const id of Object.keys(ECONOMY.community)) {
      if (!owns(id) && s().level >= STARTER_BUILDINGS[id].unlockLevel) build(id);
    }

    // Better houses: one of each building they need, then the upgrade whenever it can be paid.
    for (const id of ['sumur', 'sekolah', 'posyandu']) {
      if (!owns(id) && STARTER_BUILDINGS[id] && s().level >= STARTER_BUILDINGS[id].unlockLevel) build(id);
    }
    for (const house of s().world.buildings.filter((b) => b.definitionId === 'rumah')) {
      run({ type: 'UPGRADE_HOUSE', buildingInstanceId: house.instanceId, timestampMs: now });
    }

    // Grow the town: workshops and animals first, houses when people are missing.
    for (const def of Object.values(STARTER_BUILDINGS)) {
      if (def.category !== 'production' && def.category !== 'livestock') continue;
      if (owns(def.id) || s().level < def.unlockLevel) continue;
      if (s().population < (def.requiresPopulation ?? 0)) build('rumah');
      else build(def.id);
    }
    // fields have no limit; the bot keeps the size of farm a player would tend
    const fields = 6 + Math.floor((s().population - ECONOMY.start.population) / 10);
    while (owns('sawah') < fields && build('sawah'));

    for (const h of s().livestock) run({ type: 'FEED_ANIMAL', buildingInstanceId: h.buildingInstanceId, timestampMs: now });
    for (const f of s().factories) {
      const recipes = Object.values(STARTER_RECIPES)
        .filter((r) => r.buildingTypeId === f.buildingTypeId && r.unlockLevel <= s().level)
        // Feed comes first when the animals are short of it.
        .sort((a, b) => Number(have(a.id) >= wanted(a.id)) - Number(have(b.id) >= wanted(b.id)) || b.xpReward - a.xpReward);
      for (let slot = 0; slot < f.slots; slot++) {
        recipes.some((r) =>
          run({ type: 'START_PRODUCTION', buildingInstanceId: f.buildingInstanceId, recipeId: r.id, timestampMs: now }),
        );
      }
    }

    // Plant what is shortest; anything left over gets the most XP available.
    const planned: Record<string, number> = {};
    for (const plot of s().cropPlots.filter((p) => p.status === 'EMPTY')) {
      const crops = Object.values(STARTER_CROPS).filter(
        (crop) => crop.unlockLevel <= s().level && crop.plantingCost <= s().currency,
      );
      const short = (id: string) => wanted(id) - have(id) - (planned[id] ?? 0);
      const field = s().world.buildings.find((b) => b.instanceId === plot.buildingInstanceId);
      const units = (id: string) => (smart ? planting(s(), plot, field, id, false).units : 0);
      const best = [...crops].sort((a, b) => Math.sign(short(b.id)) - Math.sign(short(a.id)) || units(b.id) - units(a.id) || short(b.id) - short(a.id) || b.xpReward - a.xpReward)[0];
      if (run({ type: 'PLANT_CROP', buildingInstanceId: plot.buildingInstanceId, cropId: best.id, timestampMs: now, compost: smart })) {
        planned[best.id] = (planned[best.id] ?? 0) + best.harvestQuantity;
      }
    }
    return actions;
  }

  return { controller: c, checkIn, goTo: (ms: number) => (now = ms), now: () => now, earned: () => earned };
}

function play(days: number, smart = false, spender = false) {
  const bot = createBot(smart, spender);
  const reached: Record<number, number> = {};
  const idle: string[] = [];
  const note = (day: number) => {
    for (let l = 2; l <= bot.controller.getState().level; l++) reached[l] ??= day;
  };
  // The first session: half an hour of attentive play.
  for (let m = 0; m <= 30; m += 2) {
    bot.goTo(7 * HOUR + m * MIN);
    bot.checkIn();
    note(1);
  }
  for (let day = 1; day <= days; day++) {
    for (const hour of CHECK_INS) {
      const at = (day - 1) * 24 * HOUR + hour * HOUR;
      if (at <= bot.now()) continue;
      bot.goTo(at);
      if (bot.checkIn() === 0) idle.push(`day ${day} ${hour}:00`);
      note(day);
    }
  }
  return { state: bot.controller.getState(), reached, idle, earned: bot.earned() };
}

describe('pacing (GDD v3 §12)', () => {
  const run = play(30);

  it('reaches level 5 on the first day', () => {
    expect(run.reached[5]).toBe(1);
  });

  it('reaches level 8 on the first day and level 10 within two (GDD v4 §14)', () => {
    expect(run.reached[8]).toBe(1);
    expect(run.reached[10] ?? 99).toBeLessThanOrEqual(2);
  });

  it('always has something to do, for thirty days', () => {
    expect(run.idle).toEqual([]);
  });

  it('keeps gaining and never gets stuck', () => {
    const parcels = run.state.world.parcels.filter((p) => p.unlocked).length;
    process.stdout.write(`lumbung ${run.state.inventory.capacity}, materials ${JSON.stringify(run.state.materials)}, jamu ${run.state.jamu}\n`);
    process.stdout.write(
      `level reached on day ${JSON.stringify(run.reached)}, koin ${run.state.currency}, parcels ${parcels}, people ${run.state.population}, buildings ${run.state.world.buildings.length}\n`,
    );
    expect(run.state.level).toBeGreaterThanOrEqual(12);
  });

  it('pays a planner at least a quarter more by day thirty, without stalling either player', () => {
    const planner = play(30, true);
    process.stdout.write(`earned: plain ${run.earned}, planner ${planner.earned} (x${(planner.earned / run.earned).toFixed(2)}), planner level days ${JSON.stringify(planner.reached)}\n`);
    expect(planner.reached[10] ?? 99).toBeLessThanOrEqual(2);
    expect(planner.idle).toEqual([]);
    expect(planner.earned).toBeGreaterThanOrEqual(run.earned * 1.25);
  }, 60_000); // a month of play through the real controller

  it('lets a player who buys everything reach level 50 at most 35% sooner (GDD v4 §10.4)', () => {
    // level 50, as the GDD defines it: at level 20 the free player needs only four or five days, and
    // whole days make two days sooner look like 40%
    const [free, paid] = [play(120, true), play(120, true, true)];
    const advantage = 1 - paid.reached[50] / free.reached[50];
    process.stdout.write(`level 50: free day ${free.reached[50]}, buying everything day ${paid.reached[50]} (${(advantage * 100).toFixed(0)}% sooner)\n`);
    expect(free.reached[50]).toBeDefined();
    expect(advantage).toBeLessThanOrEqual(0.35);
  }, 120_000); // two runs of a hundred and twenty days
});
