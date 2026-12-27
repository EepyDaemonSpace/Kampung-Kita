import { isRoad } from '@/domain/world/surfaces';
import { hasRank } from '@/domain/town/rank';
import { ECONOMY } from '@/data/balance/economy';
import { populationCap } from '@/domain/town/town';
import type {
  BuildingDefinition,
  PlacedBuilding,
  PlacementValidationResult,
  WorldState,
} from './types';

export function getFootprintCells(
  originX: number,
  originY: number,
  width: number,
  height: number,
): Array<{ x: number; y: number }> {
  const cells: Array<{ x: number; y: number }> = [];
  for (let dy = 0; dy < height; dy++) {
    for (let dx = 0; dx < width; dx++) {
      cells.push({ x: originX + dx, y: originY + dy });
    }
  }
  return cells;
}

export function isCellOccupied(
  buildings: PlacedBuilding[],
  x: number,
  y: number,
): boolean {
  return buildings.some(
    (b) =>
      x >= b.originX &&
      x < b.originX + b.footprint.width &&
      y >= b.originY &&
      y < b.originY + b.footprint.height,
  );
}

export function hasAdjacentRoad(
  world: WorldState,
  originX: number,
  originY: number,
  width: number,
  height: number,
): boolean {
  const dirs = [
    { dx: 1, dy: 0 },
    { dx: -1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: 0, dy: -1 },
  ];

  for (let dy = 0; dy < height; dy++) {
    for (let dx = 0; dx < width; dx++) {
      const cx = originX + dx;
      const cy = originY + dy;
      for (const d of dirs) {
        const nx = cx + d.dx;
        const ny = cy + d.dy;
        if (nx >= 0 && nx < world.width && ny >= 0 && ny < world.height) {
          if (isRoad(world.terrain[ny][nx])) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

/** True when the river under either end of the footprint's long side carries on past it. */
function endsInRiver(world: WorldState, def: BuildingDefinition, originX: number, originY: number): boolean {
  const { width, height } = def.footprint;
  const [long, short] = width >= height ? [width, height] : [height, width];
  const river = (along: number, across: number) =>
    world.terrain[originY + (width >= height ? across : along)]?.[originX + (width >= height ? along : across)] === 'river';
  return Array.from({ length: short }, (_, across) => across).some(
    (across) => (river(0, across) && river(-1, across)) || (river(long - 1, across) && river(long, across)),
  );
}

/**
 * Validates building placement against all 8 rules in GDD §7.5.
 */
export function validatePlacement(
  world: WorldState,
  def: BuildingDefinition | undefined,
  originX: number,
  originY: number,
  playerCurrency: number,
  playerLevel: number,
  population = Infinity,
): PlacementValidationResult {
  // 1. Definition exists and is unlocked
  if (!def) {
    return { valid: false, error: 'DEFINITION_NOT_FOUND' };
  }
  if (playerLevel < def.unlockLevel) {
    return { valid: false, error: 'LOCKED' };
  }

  if (def.minRank && !hasRank(population, def.minRank)) {
    return { valid: false, error: 'RANK_TOO_LOW' };
  }

  if (population < (def.requiresPopulation ?? 0)) {
    return { valid: false, error: 'NOT_ENOUGH_PEOPLE' };
  }

  if (
    def.category === 'residential' &&
    Number.isFinite(population) &&
    population + ECONOMY.house.population > populationCap(world.buildings)
  ) {
    return { valid: false, error: 'POPULATION_LIMIT' };
  }

  // 2. Sufficient currency
  if (playerCurrency < def.cost) {
    return { valid: false, error: 'INSUFFICIENT_CURRENCY' };
  }

  const cells = getFootprintCells(
    originX,
    originY,
    def.footprint.width,
    def.footprint.height,
  );

  // 4. Entire footprint is inside the map
  for (const cell of cells) {
    if (
      cell.x < 0 ||
      cell.x >= world.width ||
      cell.y < 0 ||
      cell.y >= world.height
    ) {
      return { valid: false, error: 'OUT_OF_BOUNDS' };
    }
  }

  // 3. Land is unlocked
  for (const cell of cells) {
    if (!world.unlockedCells[cell.y][cell.x]) {
      return { valid: false, error: 'LAND_LOCKED' };
    }
  }

  // 5. No forbidden collision exists
  for (const cell of cells) {
    if (isCellOccupied(world.buildings, cell.x, cell.y)) {
      return { valid: false, error: 'COLLISION' };
    }
    if (def.category !== 'infrastructure' && isRoad(world.terrain[cell.y][cell.x])) {
      return { valid: false, error: 'COLLISION' };
    }
  }

  // 6. Terrain rules are satisfied
  for (const cell of cells) {
    const terrain = world.terrain[cell.y][cell.x];
    if (!def.validTerrains.includes(terrain)) {
      return { valid: false, error: 'INVALID_TERRAIN' };
    }
  }

  // a building that may stand in a river spans it: neither end of its long side stops in the water
  if (def.category !== 'infrastructure' && def.validTerrains.includes('river') && endsInRiver(world, def, originX, originY)) {
    return { valid: false, error: 'INVALID_TERRAIN' };
  }

  // 7. Required road access exists
  if (
    def.requiresRoadAccess &&
    !hasAdjacentRoad(
      world,
      originX,
      originY,
      def.footprint.width,
      def.footprint.height,
    )
  ) {
    return { valid: false, error: 'NO_ROAD_ACCESS' };
  }

  // 8. Special building constraints (maxCount)
  if (def.maxCount !== undefined) {
    const existingCount = world.buildings.filter(
      (b) => b.definitionId === def.id,
    ).length;
    if (existingCount >= def.maxCount) {
      return { valid: false, error: 'MAX_COUNT_REACHED' };
    }
  }

  return { valid: true };
}

/** Where an existing building may be moved: the placement rules without price, level or limits. */
export function validateMove(
  world: WorldState,
  def: BuildingDefinition,
  instanceId: string,
  originX: number,
  originY: number,
): PlacementValidationResult {
  const others = { ...world, buildings: world.buildings.filter((b) => b.instanceId !== instanceId) };
  const free = { ...def, cost: 0, maxCount: undefined, requiresPopulation: undefined };
  return validatePlacement(others, free, originX, originY, 0, Infinity);
}
