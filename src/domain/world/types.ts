export type TerrainType = 'grass' | 'fertile' | 'water' | 'river' | 'bridge' | 'road' | 'road_dirt' | 'road_plank' | 'road_stone' | 'road_paving' | 'road_asphalt' | 'rail' | 'rail_bridge';

export type BuildingCategory =
  | 'residential'
  | 'agriculture'
  | 'livestock'
  | 'production'
  | 'commercial'
  | 'civic'
  | 'decoration'
  | 'infrastructure';

export interface Footprint {
  width: number;
  height: number;
}

export interface BuildingDefinition {
  id: string;
  nameKey: string;
  category: BuildingCategory;
  footprint: Footprint;
  validTerrains: TerrainType[];
  requiresRoadAccess: boolean;
  cost: number;
  constructionDurationMs: number;
  /** Materials taken on top of the koin. */
  materialCost?: Record<string, number>;
  /** Town rank that unlocks a decoration. */
  minRank?: 'desa' | 'kecamatan' | 'kota_kecil';
  unlockLevel: number;
  maxCount?: number;
  requiresPopulation?: number;
  assetKey: string;
}

export interface PlacedBuilding {
  instanceId: string;
  definitionId: string;
  originX: number;
  originY: number;
  footprint: Footprint;
  /** Mirrored by the player; a long footprint is turned with it. */
  flipped?: boolean;
  /** Extra residents its surroundings have earned; never taken back. */
  bonus?: number;
  /** What placing it took, returned in full if it is removed before it is built. */
  spent?: { koin: number; materials: Record<string, number> };
  placedAt: number;
  readyAt: number;
  level: number;
}

export interface LandParcel {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  unlocked: boolean;
  unlockCost: number;
  /** Minimum player level to open this parcel (GDD D-12). */
  unlockLevel: number;
  /** Minimum town population to open this parcel (GDD D-12). */
  requiresPopulation: number;
}

export interface WorldState {
  width: number;
  height: number;
  terrain: TerrainType[][]; // [y][x]
  unlockedCells: boolean[][]; // [y][x]
  buildings: PlacedBuilding[];
  parcels: LandParcel[];
}

export type PlacementErrorCode =
  | 'DEFINITION_NOT_FOUND'
  | 'LOCKED'
  | 'INSUFFICIENT_CURRENCY'
  | 'OUT_OF_BOUNDS'
  | 'LAND_LOCKED'
  | 'COLLISION'
  | 'INVALID_TERRAIN'
  | 'NO_ROAD_ACCESS'
  | 'MAX_COUNT_REACHED'
  | 'NOT_ENOUGH_PEOPLE'
  | 'RANK_TOO_LOW'
  | 'POPULATION_LIMIT';

export interface PlacementValidationResult {
  valid: boolean;
  error?: PlacementErrorCode;
}
