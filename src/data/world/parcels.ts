/**
 * Land parcels and world size. Implements GDD §14.5 and decision D-12 (section 41.2).
 * Every number here is a starting target: tune it in this file, never in code.
 */

export const WORLD_WIDTH = 96;
export const WORLD_HEIGHT = 64;

export interface ParcelDefinition {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Minimum player level to open the parcel. */
  unlockLevel: number;
  /** Minimum town population to open the parcel. */
  requiresPopulation: number;
  /** One-off Koin cost. */
  unlockCost: number;
}

/**
 * A 4 x 4 block of parcels that covers the first 30 x 30 land, ringed by larger
 * parcels up to 62 x 62; the two outer east and south rows of the 96 x 64 map are water. The map is a rectangle:
 * the columns past 62 are four further parcels. The starter parcel is free.
 */
export const PARCEL_DEFINITIONS: readonly ParcelDefinition[] = [
  { id: 'starter', x: 0, y: 0, width: 10, height: 10, unlockLevel: 1, requiresPopulation: 0, unlockCost: 0 },
  { id: 'east', x: 10, y: 0, width: 6, height: 10, unlockLevel: 1, requiresPopulation: 0, unlockCost: 500 },
  { id: 'south', x: 0, y: 10, width: 10, height: 6, unlockLevel: 1, requiresPopulation: 0, unlockCost: 800 },
  { id: 'crossroads', x: 10, y: 10, width: 6, height: 6, unlockLevel: 3, requiresPopulation: 16, unlockCost: 1300 },
  { id: 'orchard', x: 16, y: 0, width: 8, height: 10, unlockLevel: 4, requiresPopulation: 20, unlockCost: 2000 },
  { id: 'terrace', x: 0, y: 16, width: 10, height: 8, unlockLevel: 5, requiresPopulation: 24, unlockCost: 3000 },
  { id: 'market_green', x: 16, y: 10, width: 8, height: 6, unlockLevel: 6, requiresPopulation: 28, unlockCost: 4500 },
  { id: 'highland', x: 24, y: 0, width: 6, height: 10, unlockLevel: 7, requiresPopulation: 32, unlockCost: 6500 },
  { id: 'lowland', x: 10, y: 16, width: 6, height: 8, unlockLevel: 8, requiresPopulation: 40, unlockCost: 9000 },
  { id: 'hillside', x: 24, y: 10, width: 6, height: 6, unlockLevel: 9, requiresPopulation: 48, unlockCost: 12000 },
  { id: 'heartland', x: 16, y: 16, width: 8, height: 8, unlockLevel: 10, requiresPopulation: 56, unlockCost: 16000 },
  { id: 'southshore', x: 0, y: 24, width: 10, height: 6, unlockLevel: 11, requiresPopulation: 64, unlockCost: 21000 },
  { id: 'eastbank', x: 24, y: 16, width: 6, height: 8, unlockLevel: 12, requiresPopulation: 72, unlockCost: 27000 },
  { id: 'coast', x: 10, y: 24, width: 6, height: 6, unlockLevel: 13, requiresPopulation: 80, unlockCost: 34000 },
  { id: 'bay', x: 16, y: 24, width: 8, height: 6, unlockLevel: 14, requiresPopulation: 88, unlockCost: 42000 },
  { id: 'cape', x: 24, y: 24, width: 6, height: 6, unlockLevel: 15, requiresPopulation: 100, unlockCost: 52000 },
  { id: 'fareast', x: 30, y: 0, width: 16, height: 10, unlockLevel: 15, requiresPopulation: 100, unlockCost: 66000 },
  { id: 'headland', x: 30, y: 10, width: 16, height: 10, unlockLevel: 16, requiresPopulation: 110, unlockCost: 80000 },
  { id: 'lagoon', x: 30, y: 20, width: 16, height: 10, unlockLevel: 17, requiresPopulation: 120, unlockCost: 95000 },
  { id: 'mangrove', x: 0, y: 30, width: 10, height: 16, unlockLevel: 17, requiresPopulation: 125, unlockCost: 110000 },
  { id: 'plantation', x: 10, y: 30, width: 10, height: 16, unlockLevel: 18, requiresPopulation: 130, unlockCost: 128000 },
  { id: 'waterfall', x: 20, y: 30, width: 10, height: 16, unlockLevel: 19, requiresPopulation: 140, unlockCost: 148000 },
  { id: 'summit', x: 30, y: 30, width: 16, height: 16, unlockLevel: 20, requiresPopulation: 150, unlockCost: 180000 },
  { id: 'riverbank', x: 46, y: 0, width: 16, height: 16, unlockLevel: 20, requiresPopulation: 150, unlockCost: 210000 },
  { id: 'valley', x: 46, y: 16, width: 16, height: 15, unlockLevel: 20, requiresPopulation: 155, unlockCost: 240000 },
  { id: 'eastshore', x: 46, y: 31, width: 16, height: 15, unlockLevel: 20, requiresPopulation: 160, unlockCost: 270000 },
  { id: 'southfields', x: 0, y: 46, width: 16, height: 16, unlockLevel: 20, requiresPopulation: 165, unlockCost: 300000 },
  { id: 'grove', x: 16, y: 46, width: 15, height: 16, unlockLevel: 20, requiresPopulation: 170, unlockCost: 330000 },
  { id: 'harbor', x: 31, y: 46, width: 15, height: 16, unlockLevel: 20, requiresPopulation: 175, unlockCost: 370000 },
  { id: 'lighthouse', x: 46, y: 46, width: 16, height: 16, unlockLevel: 20, requiresPopulation: 180, unlockCost: 420000 },
  { id: 'bamboowood', x: 62, y: 0, width: 16, height: 31, unlockLevel: 20, requiresPopulation: 180, unlockCost: 460000 },
  { id: 'clearriver', x: 62, y: 31, width: 16, height: 31, unlockLevel: 20, requiresPopulation: 180, unlockCost: 500000 },
  { id: 'savanna', x: 78, y: 0, width: 16, height: 31, unlockLevel: 20, requiresPopulation: 180, unlockCost: 540000 },
  { id: 'eastcape', x: 78, y: 31, width: 16, height: 31, unlockLevel: 20, requiresPopulation: 180, unlockCost: 580000 },
];
