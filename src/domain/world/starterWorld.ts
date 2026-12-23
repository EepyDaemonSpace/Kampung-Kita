import type { PriceDrop } from '@/domain/market/prices';
import type { Mastery } from '@/domain/production/mastery';
import type { Contract } from '@/domain/contracts/contracts';
import type { ProjectProgress } from '@/domain/projects/projects';
import { ECONOMY } from '@/data/balance/economy';
import {
  PARCEL_DEFINITIONS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '@/data/world/parcels';
import type { CropPlotState } from '@/domain/farming/farming';
import type { InventoryState } from '@/domain/inventory/inventory';
import type { LivestockState } from '@/domain/livestock/livestock';
import type { MarketState } from '@/domain/pasar/pasar';
import type { TaskState, WeeklyState } from '@/domain/tugas/tugas';
import type { TrainState } from '@/domain/kereta/kereta';
import type { TownOrder } from '@/domain/orders/orders';
import type { FactoryState } from '@/domain/production/production';
import type { Axe, LoggingJob } from '@/domain/forest/logging';
import type { Login } from '@/domain/daily/login';
import type { Streak } from '@/domain/daily/streak';
import type { ExpressState } from '@/domain/daily/express';
import type { League } from '@/domain/league/league';
import type { Hajatan } from '@/domain/hajatan/hajatan';
import type { Boosts } from '@/domain/store/boosters';
import type { Food } from '@/domain/town/happiness';
import type { Voyage } from '@/domain/pinisi/pinisi';
import type { Race } from '@/domain/pacu/pacu';
import type { StoredBuilding } from '@/domain/world/store';
import type { PlacedBuilding, TerrainType, WorldState } from './types';

export interface GameState {
  world: WorldState;
  currency: number;
  level: number;
  xp: number;
  population: number;
  inventory: InventoryState;
  /** Land (and later construction) materials; kept apart from the lumbung, no limit. */
  materials: Record<string, number>;
  /** Forest patches a woodcutter is working on, or has felled and not yet hauled. */
  logging: LoggingJob[];
  /** 1 the plain axe, 2 sharpened for old trees, 3 faster. */
  axe: Axe;
  /** Logging tools bought at the woodcutter's hut besides the axe (saw, crowbar). */
  tools: string[];
  cropPlots: CropPlotState[];
  livestock: LivestockState[];
  factories: FactoryState[];
  orders: TownOrder[];
  train: TrainState | null;
  /** The market truck, the pinisi's voyage, paid celebrations and the boat race. */
  truck: TrainState | null;
  voyage: Voyage | null;
  /** When the boat last came home; sailing again soon after pays a little more. Null before its first voyage. */
  boatFreeAt: number | null;
  eventsDone: string[];
  race: Race | null;
  market: MarketState;
  tasks: TaskState;
  /** Earned boosters that finish one timer. */
  jamu: number;
  /** Seed and counter for the order generator. */
  orderSeed: number;
  orderSeq: number;
  /** Orders delivered since the town was founded. */
  ordersSent: number;
  compost: number;
  /** Animal products collected toward the next compost. */
  manure: number;
  /** When the seasons began counting; null until they unlock. */
  seasonAnchor: number | null;
  /** Trust points by neighbour name. */
  trust: Record<string, number>;
  /** Workshops a trusting neighbour collects from. */
  helped: string[];
  contracts: Contract[];
  /** Contracts ever taken from each neighbour, so an offer is never repeated. */
  contractsTaken: Record<string, number>;
  projects: Record<string, ProjectProgress>;
  /** The shop (GDD §17): the purse, what was bought, what is worn and today's jamu. */
  kepeng: number;
  owned: string[];
  worn: { house?: string; train?: string };
  jamuBought: { day: number; count: number };
  extraCrew: boolean;
  /** Batches collected and speciality, by workshop type. */
  mastery: Record<string, Mastery>;
  /** Price drops from selling, by good. */
  prices: Record<string, PriceDrop>;
  /** Workshops and pens the player has stopped to free their workers. */
  paused: string[];
  /** The login ladder, the mission streak and the timed orders (GDD v4 §4.4, §4.5). */
  login: Login;
  streak: Streak;
  express: ExpressState;
  weekly: WeeklyState;
  /** The town's larder (0-100 as of `at`) and when tax was last taken (GDD v4 §4.2). */
  food: Food;
  taxAt: number;
  /** Gifts that did not fit (jamu above the cap), given back when there is room (GDD v4 §12). */
  rewardBox: { jamu: number };
  /** When a resident last moved in; the clock runs only while the town is happy (GDD v4 §4.2). */
  moveInAt: number;
  league: League;
  hajatan: Hajatan;
  /** Districts whose reward was taken. */
  districtsDone: string[];
  boosts: Boosts;
  /** Conveniences bought with Kepeng. */
  boughtBuilder: boolean;
  storageBought: number;
  slotsBought: number;
  /** Every good the town has ever held: what express orders may ask for. */
  known: string[];
  /** Workers a town from before workers mattered was given, so nothing stood idle (GDD v4 §12). */
  grantedWorkers: number;
  /** The build store (GDD v4 §4.11). */
  stored: StoredBuilding[];
  lastSimAt: number;
  nextInstanceSeq: number;
}

/**
 * Builds the world: a WORLD_WIDTH x WORLD_HEIGHT map whose two east and south edge rows
 * are water, with only the starter parcel open (GDD §14.5, D-12).
 */
export function createStarterWorld(width = WORLD_WIDTH, height = WORLD_HEIGHT): WorldState {
  const terrain: TerrainType[][] = Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (__, x) => {
      if (x >= width - 2 || y >= height - 2) return 'water';
      if ((y === 5 && x < 16) || (x === 5 && y < 16)) return 'road';
      if (x >= 1 && x <= 4 && y >= 1 && y <= 4) return 'fertile';
      return 'grass';
    }),
  );

  const unlockedCells: boolean[][] = Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (__, x) => x < 10 && y < 10),
  );

  return {
    width,
    height,
    terrain,
    unlockedCells,
    buildings: [],
    parcels: PARCEL_DEFINITIONS.map((p) => ({
      id: p.id,
      x: p.x,
      y: p.y,
      width: p.width,
      height: p.height,
      unlocked: p.id === 'starter',
      unlockCost: p.unlockCost,
      unlockLevel: p.unlockLevel,
      requiresPopulation: p.requiresPopulation,
    })),
  };
}

/** A new game (GDD §13.10): an empty camp in the forest. The player places everything. */
export function createInitialGameState(nowMs = Date.now()): GameState {
  const base = createStarterWorld();
  const { camp, materials } = ECONOMY.founding;
  const world: WorldState = {
    ...base,
    // no preset paths or fields: only open ground, and forest beyond it
    terrain: base.terrain.map((row) => row.map((t) => (t === 'water' ? t : 'grass'))),
    unlockedCells: base.unlockedCells.map((row, y) => row.map((_, x) => x < camp && y < camp)),
  };

  return {
    world,
    currency: ECONOMY.start.koin,
    level: ECONOMY.start.level,
    xp: 0,
    population: ECONOMY.start.population,
    inventory: { capacity: ECONOMY.start.barnCapacity, items: {} },
    materials: { ...materials },
    logging: [],
    axe: 1,
    tools: [],
    train: null,
    truck: null,
    voyage: null,
    boatFreeAt: null,
    eventsDone: [],
    race: null,
    market: { day: 0, offers: [] },
    tasks: { day: 0, list: [], chest: false, swapped: false },
    jamu: 0,
    cropPlots: [],
    livestock: [],
    factories: [],
    orders: [],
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
    moveInAt: 0,
    league: { week: 0, tier: 0, points: 0 },
    hajatan: { week: 0, courses: [], endsAt: 0, chest: false },
    districtsDone: [],
    boosts: { until: {}, day: 0, bought: {} },
    boughtBuilder: false,
    storageBought: 0,
    slotsBought: 0,
    known: [],
    grantedWorkers: 0,
    stored: [],
    lastSimAt: nowMs,
    nextInstanceSeq: 1,
  };
}
