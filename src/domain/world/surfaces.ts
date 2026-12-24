/** Ground the player lays tile by tile: the road kinds and the river. A road laid over a river is a bridge. */
import type { TerrainType } from './types';

export const ROAD_KINDS = ['road', 'road_dirt', 'road_plank', 'road_stone', 'road_paving', 'road_asphalt'] as const;
export const SURFACE_KINDS = [...ROAD_KINDS, 'river'] as const;
export type SurfaceKind = (typeof SURFACE_KINDS)[number];

export const isSurface = (id: string): id is SurfaceKind => (SURFACE_KINDS as readonly string[]).includes(id);

/** Anything walked and driven on: a road of any kind, or a bridge. */
export const isRoad = (terrain: TerrainType | undefined): boolean => terrain === 'bridge' || (ROAD_KINDS as readonly (string | undefined)[]).includes(terrain);
