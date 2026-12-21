import { describe, expect, it } from 'vitest';
import { STARTER_CROPS } from '@/data/crops/starterCrops';
import {
  advanceCropPlot,
  createEmptyPlot,
  harvestCrop,
  plantCrop,
} from '@/domain/farming/farming';
import type { InventoryState } from '@/domain/inventory/inventory';

describe('farming (GDD v3 §4.1)', () => {
  it('completes crop growth by timestamp and blocks harvest when inventory is full', () => {
    const plot = createEmptyPlot('bldg_1');
    const planted = plantCrop(plot, STARTER_CROPS.padi, 100, 1, 1000);
    expect(planted.ok).toBe(true);
    expect(planted.costCharged).toBe(0);

    const mid = advanceCropPlot(planted.plot, 30_000);
    expect(mid.status).toBe('GROWING');

    const ready = advanceCropPlot(mid, 1000 + STARTER_CROPS.padi.growthDurationMs);
    expect(ready.status).toBe('READY');

    const fullInv: InventoryState = { capacity: 1, items: {} };
    const blocked = harvestCrop(ready, STARTER_CROPS.padi, fullInv);
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toBe('CAPACITY_EXCEEDED');
    expect(blocked.plot.status).toBe('READY');

    const okInv: InventoryState = { capacity: 10, items: {} };
    const harvested = harvestCrop(ready, STARTER_CROPS.padi, okInv);
    expect(harvested.ok).toBe(true);
    expect(harvested.plot.status).toBe('EMPTY');
    expect(harvested.inventory.items.padi).toBe(2);
    expect(harvested.xpAwarded).toBe(2);
  });
});
