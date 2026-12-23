import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import { ECONOMY } from '@/data/balance/economy';
import { createEmptyPlot } from '@/domain/farming/farming';
import { orderReward } from '@/domain/orders/orders';
import { createFactoryState } from '@/domain/production/production';
import { createStarterWorld, type GameState } from '@/domain/world/starterWorld';

/** A small running town: six sawah (four ripe), the rice mill, the warung, the barn and one house. */
export function townState(nowMs = Date.now()): GameState {
  const world = createStarterWorld();
  // the two paths this town grew around
  world.terrain = world.terrain.map((row, y) =>
    row.map((t, x) => (t !== 'water' && ((y === 5 && x < 16) || (x === 5 && y < 16)) ? 'road' : t)),
  );
  const layout: Array<[string, number, number]> = [
    ['rumah', 6, 3],
    ['sawah', 1, 1],
    ['sawah', 2, 1],
    ['sawah', 3, 1],
    ['sawah', 1, 2],
    ['sawah', 2, 2],
    ['sawah', 3, 2],
    ['warung', 6, 6],
    ['penggilingan', 1, 6],
    ['lumbung', 7, 0],
    ['deco_tree', 0, 0],
    ['deco_tree', 8, 2],
    ['deco_lamp', 4, 6],
  ];
  world.buildings = layout.map(([definitionId, originX, originY], i) => ({
    instanceId: `bldg_${i + 1}`,
    definitionId,
    originX,
    originY,
    footprint: { ...STARTER_BUILDINGS[definitionId].footprint },
    placedAt: nowMs,
    readyAt: nowMs,
    level: 1,
  }));

  const ripe = 4;
  const fields = world.buildings.filter((b) => b.definitionId === 'sawah');
  const mill = world.buildings.find((b) => b.definitionId === 'penggilingan')!;

  return {
    world,
    currency: ECONOMY.start.koin,
    level: ECONOMY.start.level,
    xp: 0,
    population: ECONOMY.start.population,
    inventory: { capacity: ECONOMY.start.barnCapacity, items: {} },
    materials: { kayu: 100, bambu: 100, batu: 100 },
    logging: [],
    axe: 1,
    train: null,
    truck: null,
    voyage: null,
    boatFreeAt: null,
    eventsDone: [],
    race: null,
    market: { day: 0, offers: [] },
    tasks: { day: 0, list: [], chest: false, swapped: false },
    jamu: 0,
    cropPlots: fields.map((field, i) =>
      i < ripe
        ? {
            buildingInstanceId: field.instanceId,
            status: 'READY' as const,
            cropId: 'padi',
            plantedAt: nowMs - 120_000,
            readyAt: nowMs,
          }
        : createEmptyPlot(field.instanceId),
    ),
    livestock: [],
    factories: [createFactoryState(mill.instanceId, 'penggilingan')],
    // one order is waiting; the board fills the rest
    orders: [
      {
        id: 'order_0',
        resident: 'Bu Sari',
        lines: [{ itemId: 'beras', quantity: 1 }],
        ...orderReward([{ itemId: 'beras', quantity: 1 }]),
        availableAt: 0,
      },
    ],
    orderSeed: nowMs % 2_147_483_647,
    orderSeq: 1,
    ordersSent: 0,
    compost: 0,
    manure: 0,
    seasonAnchor: null,
    trust: {},
    helped: [],
    contracts: [],
    contractsTaken: {},
    projects: {},
    kepeng: 0,
    owned: [],
    worn: {},
    jamuBought: { day: 0, count: 0 },
    extraCrew: false,
    mastery: {},
    prices: {},
    paused: [],
    login: { day: 0, step: 0 },
    streak: { flames: 0, lastFull: 0 },
    express: { orders: [], seq: 1, nextAt: 0 },
    weekly: { week: 0, list: [], chest: false },
    food: { value: 100, at: nowMs },
    taxAt: nowMs,
    rewardBox: { jamu: 0 },
    tools: [],
    moveInAt: 0,
    league: { week: 0, tier: 0, points: 0 },
    hajatan: { week: 0, courses: [], endsAt: 0, chest: false },
    districtsDone: [],
    boosts: { until: {}, day: 0, bought: {} },
    boughtBuilder: false,
    storageBought: 0,
    slotsBought: 0,
    known: [],
    grantedWorkers: 100,
    stored: [],
    lastSimAt: nowMs,
    nextInstanceSeq: layout.length + 1,
  };
}
