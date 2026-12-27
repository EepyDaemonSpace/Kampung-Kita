import { z } from 'zod';
import { ECONOMY } from '@/data/balance/economy';
import { crew } from '@/domain/town/workers';
import { PARCEL_DEFINITIONS, WORLD_HEIGHT, WORLD_WIDTH } from '@/data/world/parcels';
import { createStarterWorld, type GameState } from '@/domain/world/starterWorld';
import { migrateStateV3ToV4 } from '@/persistence/migrations/v3ToV4';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import { validateMove } from '@/domain/world/placement';
import type { WorldState } from '@/domain/world/types';

export const CURRENT_SAVE_SCHEMA_VERSION = 6;

const InventorySchema = z.object({
  capacity: z.number().int().positive(),
  items: z.record(z.string(), z.number().int().nonnegative()),
});

const PlacedBuildingSchema = z.object({
  instanceId: z.string(),
  definitionId: z.string(),
  originX: z.number().int().nonnegative(),
  originY: z.number().int().nonnegative(),
  footprint: z.object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
  flipped: z.boolean().optional(),
  bonus: z.number().int().nonnegative().optional(),
  spent: z.object({ koin: z.number().nonnegative(), materials: z.record(z.string(), z.number().nonnegative()) }).optional(),
  placedAt: z.number(),
  readyAt: z.number(),
  level: z.number().int().positive(),
});

const CropPlotSchema = z.object({
  buildingInstanceId: z.string(),
  status: z.enum(['EMPTY', 'GROWING', 'READY']),
  cropId: z.string().optional(),
  plantedAt: z.number().optional(),
  readyAt: z.number().optional(),
  soil: z.number().int().min(0).max(3).optional(),
  lastCrop: z.string().optional(),
  units: z.number().int().positive().optional(),
  special: z.boolean().optional(),
});

const LivestockSchema = z.object({
  buildingInstanceId: z.string(),
  definitionId: z.string(),
  animals: z.array(
    z.object({
      status: z.enum(['IDLE', 'PRODUCING', 'READY']),
      startedAt: z.number().optional(),
      readyAt: z.number().optional(),
    }),
  ),
});

const FactorySchema = z.object({
  buildingInstanceId: z.string(),
  buildingTypeId: z.string(),
  slots: z.number().int().positive(),
  jobs: z.array(
    z.object({
      recipeId: z.string(),
      startedAt: z.number(),
      readyAt: z.number(),
      special: z.boolean().optional(),
      usedSpecial: z.record(z.string(), z.number().int().positive()).optional(),
    }),
  ),
  lastRecipeId: z.string().optional(),
});

const ContractSchema = z.object({
  id: z.string(),
  resident: z.string(),
  itemId: z.string(),
  units: z.number().int().positive(),
  delivered: z.number().int().nonnegative(),
  special: z.number().int().nonnegative().optional(),
  days: z.number().positive(),
  expiresAt: z.number(),
  unitPrice: z.number().nonnegative(),
});

const ProjectSchema = z.object({
  koin: z.number().int().nonnegative(),
  goods: z.record(z.string(), z.number().int().nonnegative()),
  materials: z.record(z.string(), z.number().int().nonnegative()),
  done: z.boolean(),
});

const OrderSchema = z.object({
  id: z.string(),
  resident: z.string(),
  lines: z.array(z.object({ itemId: z.string(), quantity: z.number().int().positive() })),
  rewardCurrency: z.number().int().nonnegative(),
  rewardXp: z.number().int().nonnegative(),
  availableAt: z.number(),
});

const TrainSchema = z.object({
  seq: z.number().int().positive(),
  wagons: z.array(
    z.object({ itemId: z.string(), quantity: z.number().int().positive(), loaded: z.boolean(), special: z.number().int().nonnegative().optional() }),
  ),
  returnsAt: z.number().nullable(),
  swapped: z.boolean(),
  openedAt: z.number().optional(),
  early: z.boolean().optional(),
});

const MarketSchema = z.object({
  day: z.number().int().nonnegative(),
  offers: z.array(
    z.object({
      kind: z.enum(['buy', 'sell']),
      itemId: z.string(),
      quantity: z.number().int().positive(),
      price: z.number().int().nonnegative(),
      taken: z.boolean(),
    }),
  ),
});

const MissionSchema = z.object({
  kind: z.enum(['harvest', 'orders', 'goods', 'animals', 'wagons', 'express']),
  goal: z.number().int().positive(),
  progress: z.number().int().nonnegative(),
  claimed: z.boolean().default(false),
});

const TaskSchema = z.object({
  day: z.number().int().nonnegative(),
  list: z.array(MissionSchema),
  chest: z.boolean().default(false),
  swapped: z.boolean().default(false),
});

const WeeklySchema = z.object({ week: z.number(), list: z.array(MissionSchema), chest: z.boolean() });

export const SavePayloadSchema = z.object({
  schemaVersion: z.number().int().positive(),
  savedAt: z.number(),
  revision: z.number().int().nonnegative(),
  state: z.object({
    world: z.object({
      width: z.number().int().positive(),
      height: z.number().int().positive(),
      terrain: z.array(z.array(z.enum(['grass', 'fertile', 'water', 'river', 'bridge', 'road', 'road_dirt', 'road_plank', 'road_stone', 'road_paving', 'road_asphalt', 'rail', 'rail_bridge']))),
      unlockedCells: z.array(z.array(z.boolean())),
      buildings: z.array(PlacedBuildingSchema),
      parcels: z.array(
        z.object({
          id: z.string(),
          x: z.number().int().nonnegative(),
          y: z.number().int().nonnegative(),
          width: z.number().int().positive(),
          height: z.number().int().positive(),
          unlocked: z.boolean(),
          unlockCost: z.number().int().nonnegative(),
          unlockLevel: z.number().int().positive(),
          requiresPopulation: z.number().int().nonnegative(),
        }),
      ),
    }),
    currency: z.number().int().nonnegative(),
    level: z.number().int().positive(),
    xp: z.number().int().nonnegative(),
    population: z.number().int().nonnegative(),
    inventory: InventorySchema,
    materials: z.record(z.string(), z.number().int().nonnegative()).default({}),
    cropPlots: z.array(CropPlotSchema),
    livestock: z.array(LivestockSchema),
    factories: z.array(FactorySchema),
    orders: z.array(OrderSchema),
    train: TrainSchema.nullable().default(null),
    truck: TrainSchema.nullable().default(null),
    voyage: z.object({ island: z.enum(['bali', 'sulawesi', 'papua']), returnsAt: z.number(), early: z.boolean().optional() }).nullable().default(null),
    boatFreeAt: z.number().nullable().default(null),
    eventsDone: z.array(z.string()).default([]),
    race: z
      .object({ week: z.number(), strokes: z.number().nonnegative(), last: z.object({ place: z.number(), koin: z.number() }).optional() })
      .nullable()
      .default(null),
    market: MarketSchema.default({ day: 0, offers: [] }),
    tasks: TaskSchema.default({ day: 0, list: [], chest: false, swapped: false }),
    weekly: WeeklySchema.default({ week: 0, list: [], chest: false }),
    jamu: z.number().int().nonnegative().default(0),
    logging: z.array(z.object({ patch: z.string(), readyAt: z.number() })),
    axe: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    tools: z.array(z.string()).default([]),
    orderSeed: z.number().int().nonnegative(),
    orderSeq: z.number().int().positive(),
    ordersSent: z.number().int().nonnegative().default(0),
    compost: z.number().int().nonnegative().default(0),
    /** Animal products collected toward the next compost. */
    manure: z.number().int().nonnegative().default(0),
    seasonAnchor: z.number().nullable().default(null),
    trust: z.record(z.string(), z.number().nonnegative()).default({}),
    helped: z.array(z.string()).default([]),
    contracts: z.array(ContractSchema).default([]),
    contractsTaken: z.record(z.string(), z.number().int().nonnegative()).default({}),
    projects: z.record(z.string(), ProjectSchema).default({}),
    kepeng: z.number().int().default(0),
    owned: z.array(z.string()).default([]),
    worn: z.object({ house: z.string().optional(), train: z.string().optional() }).default({}),
    jamuBought: z.object({ day: z.number(), count: z.number().int().nonnegative() }).default({ day: 0, count: 0 }),
    extraCrew: z.boolean().default(false),
    mastery: z.record(z.string(), z.object({ batches: z.number().int().nonnegative(), speciality: z.enum(['cepat', 'banyak', 'teliti']).optional() })).default({}),
    prices: z.record(z.string(), z.object({ drop: z.number().min(0).max(1), at: z.number() })).default({}),
    paused: z.array(z.string()).default([]),
    food: z.object({ value: z.number().min(0).max(100), at: z.number() }).default({ value: 100, at: 0 }),
    taxAt: z.number().default(0),
    league: z
      .object({ week: z.number(), tier: z.number().int().nonnegative(), points: z.number().nonnegative(), last: z.object({ place: z.number(), tier: z.number(), kepeng: z.number() }).optional() })
      .default({ week: 0, tier: 0, points: 0 }),
    hajatan: z
      .object({
        week: z.number(),
        courses: z.array(z.object({ lines: z.array(z.object({ itemId: z.string(), quantity: z.number().int().positive() })), rewardCurrency: z.number(), rewardXp: z.number(), done: z.boolean() })),
        endsAt: z.number(),
        chest: z.boolean(),
      })
      .default({ week: 0, courses: [], endsAt: 0, chest: false }),
    districtsDone: z.array(z.string()).default([]),
    boosts: z.object({ until: z.record(z.string(), z.number()), day: z.number(), bought: z.record(z.string(), z.number()) }).default({ until: {}, day: 0, bought: {} }),
    boughtBuilder: z.boolean().default(false),
    storageBought: z.number().int().nonnegative().default(0),
    slotsBought: z.number().int().nonnegative().default(0),
    known: z.array(z.string()).default([]),
    login: z.object({ day: z.number(), step: z.number().int().nonnegative() }).default({ day: 0, step: 0 }),
    streak: z.object({ flames: z.number().int().nonnegative(), lastFull: z.number() }).default({ flames: 0, lastFull: 0 }),
    rewardBox: z.object({ jamu: z.number().int().nonnegative() }).default({ jamu: 0 }),
    moveInAt: z.number().default(0),
    express: z
      .object({
        orders: z.array(
          z.object({
            id: z.string(),
            resident: z.string(),
            lines: z.array(z.object({ itemId: z.string(), quantity: z.number().int().positive() })),
            rewardCurrency: z.number().int().nonnegative(),
            rewardXp: z.number().int().nonnegative(),
            expiresAt: z.number(),
          }),
        ),
        seq: z.number().int().positive(),
        nextAt: z.number(),
      })
      .default({ orders: [], seq: 1, nextAt: 0 }),
    grantedWorkers: z.number().int().nonnegative().default(0),
    stored: z
      .array(z.object({ building: PlacedBuildingSchema, storedAt: z.number(), crop: CropPlotSchema.optional(), herd: LivestockSchema.optional(), factory: FactorySchema.optional() }))
      .default([]),
    lastSimAt: z.number(),
    nextInstanceSeq: z.number().int().positive(),
  }),
});

export type SavePayload = z.infer<typeof SavePayloadSchema>;

export function createSavePayload(
  state: GameState,
  revision: number,
  savedAt = Date.now(),
): SavePayload {
  const payload: SavePayload = {
    schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
    savedAt,
    revision,
    state,
  };
  return SavePayloadSchema.parse(payload);
}

type LegacyParcel = { id?: unknown; unlocked?: unknown; unlockCost?: unknown };

/**
 * v2 -> v3 (GDD D-12): grows the world to the current map size and adds the new parcels
 * locked. Buildings, player-built roads and opened land are kept; old inland water that
 * now lies inside the land becomes grass. Anything malformed is left for Zod to reject.
 */
/** Also used whenever a save's map is smaller than today's. */
function migrateWorldV2ToV3(world: unknown): unknown {
  if (!world || typeof world !== 'object') return world;
  const old = world as {
    width?: unknown;
    height?: unknown;
    terrain?: unknown;
    unlockedCells?: unknown;
    parcels?: unknown;
  };
  if (
    typeof old.width !== 'number' ||
    typeof old.height !== 'number' ||
    !Array.isArray(old.terrain) ||
    !Array.isArray(old.unlockedCells) ||
    !Array.isArray(old.parcels)
  ) {
    return world;
  }

  const fresh = createStarterWorld(WORLD_WIDTH, WORLD_HEIGHT);
  const terrain = fresh.terrain.map((row) => [...row]);
  const unlockedCells = fresh.unlockedCells.map((row) => row.map(() => false));
  for (let y = 0; y < Math.min(old.height, WORLD_HEIGHT); y++) {
    for (let x = 0; x < Math.min(old.width, WORLD_WIDTH); x++) {
      const t = (old.terrain as string[][])[y]?.[x];
      if (t) {
        const inland = x < WORLD_WIDTH - 2 && y < WORLD_HEIGHT - 2;
        terrain[y][x] = (t === 'water' && inland ? 'grass' : t) as typeof terrain[number][number];
      }
      unlockedCells[y][x] = Boolean((old.unlockedCells as boolean[][])[y]?.[x]);
    }
  }

  const byId = new Map<string, LegacyParcel>();
  for (const p of old.parcels as LegacyParcel[]) {
    if (p && typeof p.id === 'string') byId.set(p.id, p);
  }
  const parcels = PARCEL_DEFINITIONS.map((def) => {
    const prior = byId.get(def.id);
    const unlocked = prior?.unlocked === true || def.id === 'starter';
    return {
      id: def.id,
      x: def.x,
      y: def.y,
      width: def.width,
      height: def.height,
      unlocked,
      // A parcel the player already paid for keeps the price they paid.
      unlockCost: unlocked && typeof prior?.unlockCost === 'number' ? prior.unlockCost : def.unlockCost,
      unlockLevel: def.unlockLevel,
      requiresPopulation: def.requiresPopulation,
    };
  });

  return { ...(world as object), width: WORLD_WIDTH, height: WORLD_HEIGHT, terrain, unlockedCells, parcels };
}

/** The warung grew to 2x2 tiles: an older one takes the nearest free plot of that size, its own spot first. */
function widenWarung(world: WorldState): WorldState {
  const old = world.buildings.find((b) => b.definitionId === 'warung' && (b.footprint.width < 2 || b.footprint.height < 2));
  if (!old) return world;
  const def = STARTER_BUILDINGS.warung;
  for (let distance = 0; distance < world.width + world.height; distance++) {
    for (let dx = -distance; dx <= distance; dx++) {
      for (const dy of [distance - Math.abs(dx), Math.abs(dx) - distance]) {
        const originX = old.originX + dx;
        const originY = old.originY + dy;
        if (!validateMove(world, def, old.instanceId, originX, originY).valid) continue;
        const moved = { ...old, originX, originY, footprint: { ...def.footprint } };
        return { ...world, buildings: world.buildings.map((b) => (b === old ? moved : b)) };
      }
    }
  }
  return world; // no room anywhere: it stays as saved
}

export function parseAndMigrateSave(
  raw: unknown,
): { ok: true; payload: SavePayload } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'INVALID_SAVE_OBJECT' };
  }

  const candidate = { ...(raw as Record<string, unknown>) };
  if (candidate.schemaVersion === 1 && candidate.state && typeof candidate.state === 'object') {
    const st = { ...(candidate.state as Record<string, unknown>) };
    st.livestock = st.livestock ?? [];
    st.orders = st.orders ?? [];
    candidate.state = st;
    candidate.schemaVersion = 2;
  }
  if (candidate.schemaVersion === 2 && candidate.state && typeof candidate.state === 'object') {
    const st = { ...(candidate.state as Record<string, unknown>) };
    st.world = migrateWorldV2ToV3(st.world);
    candidate.state = st;
    candidate.schemaVersion = 3;
  }
  if (candidate.schemaVersion === 3 && candidate.state && typeof candidate.state === 'object') {
    candidate.state = migrateStateV3ToV4(candidate.state, Number(candidate.savedAt) || 0);
    candidate.schemaVersion = 4;
  }
  // v5: logging replaces buying land, so the stakes and hoes it was paid with become wood
  if (candidate.schemaVersion === 4 && candidate.state && typeof candidate.state === 'object') {
    const st = candidate.state as Record<string, unknown>;
    const { patok = 0, cangkul = 0, ...materials } = (st.materials ?? {}) as Record<string, number>;
    if (patok + cangkul > 0) materials.kayu = (materials.kayu ?? 0) + 2 * (patok + cangkul);
    candidate.state = { ...st, materials, logging: [], axe: 1 };
    candidate.schemaVersion = 5;
  }

  // Workers began to matter: give a standing town the hands its buildings need.
  if (candidate.schemaVersion === 5 && candidate.state && typeof candidate.state === 'object') {
    const st = candidate.state as Record<string, unknown>;
    const buildings = (st.world as { buildings?: Array<{ definitionId: string; level: number }> } | undefined)?.buildings ?? [];
    const needed = buildings.reduce((sum, b) => sum + crew(b), 0);
    const have = Math.floor(Number(st.population ?? 0) / ECONOMY.workers.residents);
    const at = Number(st.lastSimAt ?? 0);
    candidate.state = { ...st, paused: [], grantedWorkers: Math.max(0, needed - have), food: { value: 100, at }, taxAt: at };
    candidate.schemaVersion = 6;
  }

  // The island grew: a town saved on a smaller map is moved onto the current one.
  const saved = (candidate.state as { world?: { width?: number } } | undefined)?.world;
  if (typeof saved?.width === 'number' && saved.width < WORLD_WIDTH) {
    const st = candidate.state as Record<string, unknown>;
    candidate.state = { ...st, world: migrateWorldV2ToV3(st.world) };
  }

  const parsed = SavePayloadSchema.safeParse(candidate);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.message };
  }
  // a time that was never written means "now": zero would read as last fed in 1970
  const { data } = parsed;
  if (!data.state.food.at) data.state.food = { ...data.state.food, at: data.state.lastSimAt };
  data.state.taxAt ||= data.state.lastSimAt;
  data.state.world = widenWarung(data.state.world as WorldState) as typeof data.state.world;
  return { ok: true, payload: data };
}
