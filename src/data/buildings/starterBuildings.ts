import { ECONOMY, houseCost } from '@/data/balance/economy';
import type { BuildingCategory, BuildingDefinition, PlacedBuilding } from '@/domain/world/types';
import { SURFACE_KINDS } from '@/domain/world/surfaces';

/** Art per building. */
const ASSET: Record<string, string> = {
  sawah: 'sawah',
  rumah: 'bldg_house_lvl1',
  warung: 'bldg_warung_lvl1',
  rumah_lurah: 'bldg_rumah_lurah',
  bengkel_bangunan: 'bldg_bengkel_bangunan',
  lumbung: 'bldg_storage',
  rumah_penebang: 'bldg_penebang',
  sumur: 'deco_sumur',
  gardu: 'bldg_gardu',
  deco_air_mancur: 'deco_air_mancur',
  deco_patung: 'deco_patung',
  deco_gong: 'deco_gong',
  shop_piala_kayu: 'deco_piala_kayu',
  shop_piala_bata: 'deco_piala_bata',
  shop_piala_perunggu: 'deco_piala_perunggu',
  shop_piala_perak: 'deco_piala_perak',
  shop_piala_emas: 'deco_piala_emas',
  menara_air: 'bldg_menara_air',
  klinik: 'bldg_klinik',
  shop_penjor: 'deco_penjor',
  shop_gazebo: 'deco_gazebo',
  landmark_jembatan: 'landmark_jembatan',
  landmark_gapura: 'landmark_gapura',
  landmark_alun_alun: 'landmark_alun_alun',
  landmark_stasiun: 'landmark_stasiun',
  landmark_candi: 'landmark_candi',
  landmark_irigasi: 'landmark_irigasi',
  landmark_pasar_besar: 'landmark_pasar_besar',
  landmark_balai_desa: 'landmark_balai_desa',
  shop_bendera: 'deco_bendera',
  shop_gapura: 'deco_gapura',
  tambang: 'bldg_tambang',
  kandang_komodo: 'bldg_kandang_komodo',
  kandang_jalak: 'bldg_kandang_jalak',
  kandang_orangutan: 'bldg_kandang_orangutan',
  kandang_anoa: 'bldg_kandang_anoa',
  road: 'tile_road',
  road_dirt: 'tile_road_dirt',
  road_plank: 'tile_road_plank',
  road_stone: 'tile_road_stone',
  road_paving: 'tile_road_paving',
  road_asphalt: 'tile_road_asphalt',
  river: 'tile_river',
  rail: 'tile_rail',
  stasiun_kecil: 'bldg_stasiun_kecil',
  penggilingan: 'bldg_rice_mill',
  pabrik_pakan: 'bldg_feed_mill',
  dapur_keripik: 'bldg_snack_workshop',
  rumah_tempe: 'bldg_rumah_tempe',
  warung_masak: 'bldg_food_workshop',
  pabrik_gula: 'bldg_pabrik_gula',
  dapur_jajanan: 'bldg_bakery',
  kedai_minum: 'bldg_kedai_minum',
  kandang_ayam: 'bldg_chicken_coop',
  kandang_sapi: 'bldg_cow_shed',
  kolam_lele: 'bldg_kolam_lele',
  pos_ronda: 'bldg_pos_ronda',
  posyandu: 'bldg_posyandu',
  sekolah: 'bldg_sekolah',
  pendopo: 'bldg_pendopo',
  balai_desa: 'bldg_civic_hall',
};

function define(
  id: string,
  category: BuildingCategory,
  cost: number,
  unlockLevel: number,
  extra: Partial<BuildingDefinition> = {},
): [string, BuildingDefinition] {
  return [
    id,
    {
      id,
      nameKey: `building.${id}`,
      category,
      footprint: { width: 2, height: 2 },
      validTerrains: ['grass'],
      requiresRoadAccess: false,
      cost,
      constructionDurationMs: 0,
      unlockLevel,
      assetKey: ASSET[id] ?? id,
      ...extra,
    },
  ];
}

const tile = { width: 1, height: 1 };
const b = ECONOMY.buildings;

export const STARTER_BUILDINGS: Record<string, BuildingDefinition> = Object.fromEntries([
  define('sawah', 'agriculture', b.sawah.cost, b.sawah.level, {
    footprint: tile,
    validTerrains: ['grass', 'fertile'],
  }),
  define('rumah', 'residential', b.rumah.cost, b.rumah.level),
  define('warung', 'commercial', b.warung.cost, b.warung.level, {
    maxCount: 1,
  }),
  define('sumur', 'civic', b.sumur.cost, b.sumur.level, { footprint: tile }),
  define('deco_sign', 'decoration', b.deco_sign.cost, b.deco_sign.level, { footprint: tile, minRank: 'desa' }),
  define('deco_gate', 'decoration', b.deco_gate.cost, b.deco_gate.level, { footprint: tile, minRank: 'kecamatan' }),
  define('deco_clock', 'decoration', b.deco_clock.cost, b.deco_clock.level, { footprint: tile, minRank: 'kota_kecil' }),
  define('deco_lantern', 'decoration', b.deco_lantern.cost, b.deco_lantern.level, { footprint: tile, minRank: 'desa' }),
  define('deco_penjor_merah', 'decoration', b.deco_penjor_merah.cost, b.deco_penjor_merah.level, { footprint: tile, minRank: 'kecamatan' }),
  ...(['deco_air_mancur', 'deco_patung', 'deco_gong'] as const).map((id) => define(id, 'decoration', b[id].cost, b[id].level, { footprint: tile })),
  define('gardu', 'civic', b.gardu.cost, b.gardu.level, { maxCount: b.gardu.max, footprint: { width: b.gardu.tiles, height: b.gardu.tiles } }),
  define('menara_air', 'civic', b.menara_air.cost, b.menara_air.level, { maxCount: b.menara_air.max, materialCost: b.menara_air.materials }),
  define('rumah_penebang', 'civic', b.rumah_penebang.cost, b.rumah_penebang.level, {
    maxCount: b.rumah_penebang.max,
    materialCost: b.rumah_penebang.materials,
  }),
  define('lumbung', 'civic', b.lumbung.cost, b.lumbung.level, { maxCount: 1 }),
  ...Object.entries(ECONOMY.workshops).map(([id, w]) =>
    define(id, 'production', w.cost, w.level, { requiresPopulation: w.population, maxCount: 1 }),
  ),
  ...Object.values(ECONOMY.animals).map((a) =>
    define(a.building, 'livestock', a.cost, a.level, { maxCount: 1 }),
  ),
  ...Object.entries(ECONOMY.community).map(([id, c]) =>
    // a few stand on a bigger plot than the usual 2x2, so the picture is not dwarfed by its neighbours
    define(id, 'civic', c.cost, c.level, { maxCount: 1, ...((c as { tiles?: number }).tiles ? { footprint: { width: (c as { tiles: number }).tiles, height: (c as { tiles: number }).tiles } } : {}) }),
  ),
  ...Object.values(ECONOMY.park).map((a) => define(a.building, 'livestock', a.cost, a.level, { maxCount: 1 })),
  // a village halt: the track may start here before the grand station stands
  define('stasiun_kecil', 'commercial', b.stasiun_kecil.cost, b.stasiun_kecil.level, { maxCount: 1, footprint: { width: 4, height: 4 } }),
  // a road may also be laid over a river, where it becomes a bridge
  ...SURFACE_KINDS.map((id) =>
    define(id, 'infrastructure', b[id].cost, b[id].level, {
      footprint: tile,
      // roads and track bridge the river
      validTerrains: id === 'river' ? ['grass', 'fertile'] : ['grass', 'fertile', 'river'],
    }),
  ),
  ...(['deco_tree', 'deco_lamp', 'deco_bush', 'deco_tree_banana', 'deco_tree_bamboo'] as const).map((id) =>
    define(id, 'decoration', b[id].cost, b[id].level, { footprint: tile }),
  ),
  // what a finished town project leaves behind: free, one of each, looks only
  ...(['landmark_pasar_besar', 'landmark_gapura'] as const).map((id) => define(id, 'decoration', b[id].cost, b[id].level, { maxCount: 1, footprint: { width: 8, height: 8 } })),
  define('landmark_stasiun', 'decoration', b.landmark_stasiun.cost, b.landmark_stasiun.level, { maxCount: 1, footprint: { width: 10, height: 10 } }),
  ...(['landmark_irigasi', 'landmark_balai_desa', 'landmark_candi'] as const).map((id) => define(id, 'decoration', b[id].cost, b[id].level, { maxCount: 1, footprint: { width: 9, height: 9 } })),
  define('landmark_alun_alun', 'decoration', b.landmark_alun_alun.cost, b.landmark_alun_alun.level, { maxCount: 1, footprint: { width: 10, height: 10 } }),
  define('landmark_jembatan', 'decoration', b.landmark_jembatan.cost, b.landmark_jembatan.level, { maxCount: 1, footprint: { width: 6, height: 3 }, validTerrains: ['grass', 'fertile', 'river'] }),
  // from the Kepeng shop: looks only, so their ids stay out of the decorations houses count
  ...(['shop_penjor', 'shop_gazebo', 'shop_bendera', 'shop_gapura', 'shop_piala_kayu', 'shop_piala_bata', 'shop_piala_perunggu', 'shop_piala_perak', 'shop_piala_emas'] as const).map((id) => define(id, 'decoration', b[id].cost, b[id].level, { footprint: tile })),
]);

/** The definition as it applies right now: a house costs more the more there are. */
export function buildingFor(
  id: string,
  buildings: PlacedBuilding[],
): BuildingDefinition | undefined {
  const def = STARTER_BUILDINGS[id];
  if (!def) return undefined;
  if (id === 'rumah') {
    return { ...def, cost: houseCost(buildings.filter((x) => x.definitionId === 'rumah').length) };
  }
  return def;
}

/** What placing this costs now: the first fields of a town are free. */
export const buildCost = (def: BuildingDefinition, buildings: readonly PlacedBuilding[]): number =>
  def.id === 'sawah' && buildings.filter((b) => b.definitionId === 'sawah').length < ECONOMY.founding.freeSawah ? 0 : def.cost;
