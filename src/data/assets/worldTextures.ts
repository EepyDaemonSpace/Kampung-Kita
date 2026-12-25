import badgeAnimal from '@/assets/gen/badge_animal.webp';
import badgeGrowing from '@/assets/gen/badge_growing.webp';
import badgeProduction from '@/assets/gen/badge_production.webp';
import badgeReady from '@/assets/gen/badge_ready.webp';
import cloudA from '@/assets/gen/cloud_a.webp';
import cloudB from '@/assets/gen/cloud_b.webp';
import groundFertile from '@/assets/gen/ground_fertile.webp';
import groundGrassA from '@/assets/gen/ground_grass_a.webp';
import groundGrassB from '@/assets/gen/ground_grass_b.webp';
import groundRoad from '@/assets/gen/ground_road.webp';
import groundWater from '@/assets/gen/ground_water.webp';
import groundRoadDirt from '@/assets/gen/ground_road_dirt.webp';
import groundRoadPlank from '@/assets/gen/ground_road_plank.webp';
import groundRoadStone from '@/assets/gen/ground_road_stone.webp';
import groundRoadPaving from '@/assets/gen/ground_road_paving.webp';
import groundRoadAsphalt from '@/assets/gen/ground_road_asphalt.webp';
import groundRiver from '@/assets/gen/ground_river.webp';
import hudTimer from '@/assets/gen/hud_timer.webp';

/** Textures the world scene draws that are not buildings, keyed by texture key. */
export const WORLD_TEXTURES: Record<string, string> = {
  cloud_a: cloudA,
  cloud_b: cloudB,
  ground_grass_a: groundGrassA,
  ground_grass_b: groundGrassB,
  ground_fertile: groundFertile,
  ground_road: groundRoad,
  ground_water: groundWater,
  ground_road_dirt: groundRoadDirt,
  ground_road_plank: groundRoadPlank,
  ground_road_stone: groundRoadStone,
  ground_road_paving: groundRoadPaving,
  ground_road_asphalt: groundRoadAsphalt,
  ground_river: groundRiver,
  badge_animal: badgeAnimal,
  badge_growing: badgeGrowing,
  badge_production: badgeProduction,
  badge_ready: badgeReady,
  hud_timer: hudTimer,
};
