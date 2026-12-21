import type { CropDefinition } from '@/data/crops/starterCrops';
import { addItems, type InventoryState, STAR } from '@/domain/inventory/inventory';

export type CropPlotStatus = 'EMPTY' | 'GROWING' | 'READY';

export interface CropPlotState {
  buildingInstanceId: string;
  status: CropPlotStatus;
  cropId?: string;
  plantedAt?: number;
  readyAt?: number;
  /** Fertility 0-3, what grew here last, and the yield fixed when the crop was planted. */
  soil?: number;
  lastCrop?: string;
  units?: number;
  /** Planted in the best soil, so the harvest is starred. */
  special?: boolean;
}

export type FarmingError =
  | 'PLOT_NOT_FOUND'
  | 'PLOT_NOT_EMPTY'
  | 'PLOT_NOT_READY'
  | 'CROP_NOT_FOUND'
  | 'LOCKED'
  | 'INSUFFICIENT_CURRENCY'
  | 'CAPACITY_EXCEEDED';

export function createEmptyPlot(buildingInstanceId: string): CropPlotState {
  return { buildingInstanceId, status: 'EMPTY' };
}

export function plantCrop(
  plot: CropPlotState,
  crop: CropDefinition | undefined,
  playerCurrency: number,
  playerLevel: number,
  nowMs: number,
): {
  ok: boolean;
  plot: CropPlotState;
  costCharged: number;
  error?: FarmingError;
} {
  if (!crop) {
    return { ok: false, plot, costCharged: 0, error: 'CROP_NOT_FOUND' };
  }
  if (plot.status !== 'EMPTY') {
    return { ok: false, plot, costCharged: 0, error: 'PLOT_NOT_EMPTY' };
  }
  if (playerLevel < crop.unlockLevel) {
    return { ok: false, plot, costCharged: 0, error: 'LOCKED' };
  }
  if (playerCurrency < crop.plantingCost) {
    return { ok: false, plot, costCharged: 0, error: 'INSUFFICIENT_CURRENCY' };
  }

  return {
    ok: true,
    costCharged: crop.plantingCost,
    plot: {
      buildingInstanceId: plot.buildingInstanceId,
      status: 'GROWING',
      cropId: crop.id,
      plantedAt: nowMs,
      readyAt: nowMs + crop.growthDurationMs,
    },
  };
}

export function advanceCropPlot(plot: CropPlotState, nowMs: number): CropPlotState {
  if (plot.status === 'GROWING' && plot.readyAt !== undefined && nowMs >= plot.readyAt) {
    return { ...plot, status: 'READY' };
  }
  return plot;
}

export function harvestCrop(
  plot: CropPlotState,
  crop: CropDefinition | undefined,
  inventory: InventoryState,
): {
  ok: boolean;
  plot: CropPlotState;
  inventory: InventoryState;
  xpAwarded: number;
  harvestedItemId?: string;
  harvestedQuantity?: number;
  error?: FarmingError;
} {
  if (!crop) {
    return { ok: false, plot, inventory, xpAwarded: 0, error: 'CROP_NOT_FOUND' };
  }
  if (plot.status !== 'READY') {
    return { ok: false, plot, inventory, xpAwarded: 0, error: 'PLOT_NOT_READY' };
  }

  const units = plot.units ?? crop.harvestQuantity;
  const itemId = plot.special ? crop.harvestItemId + STAR : crop.harvestItemId;
  const added = addItems(inventory, itemId, units);
  if (!added.ok) {
    return {
      ok: false,
      plot,
      inventory,
      xpAwarded: 0,
      error: 'CAPACITY_EXCEEDED',
    };
  }

  return {
    ok: true,
    // the field remembers its soil and what grew on it
    plot: { ...createEmptyPlot(plot.buildingInstanceId), soil: plot.soil, lastCrop: plot.lastCrop },
    inventory: added.inventory,
    xpAwarded: crop.xpReward * units,
    harvestedItemId: itemId,
    harvestedQuantity: units,
  };
}
