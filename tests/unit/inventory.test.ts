import { describe, expect, it } from 'vitest';
import {
  addItems,
  getUsedCapacity,
  removeItems,
  transferAtomic,
  type InventoryState,
} from '@/domain/inventory/inventory';

describe('inventory & atomic transfers (GDD §11)', () => {
  it('adds and removes items while tracking total capacity', () => {
    let inv: InventoryState = { capacity: 10, items: {} };
    const r1 = addItems(inv, 'rice', 6);
    expect(r1.ok).toBe(true);
    inv = r1.inventory;
    expect(getUsedCapacity(inv)).toBe(6);

    const r2 = removeItems(inv, 'rice', 4);
    expect(r2.ok).toBe(true);
    expect(r2.inventory.items.rice).toBe(2);
  });

  it('rejects overflow without mutating inventory', () => {
    const inv: InventoryState = { capacity: 5, items: { rice: 4 } };
    const res = addItems(inv, 'corn', 2);
    expect(res.ok).toBe(false);
    expect(res.error).toBe('CAPACITY_EXCEEDED');
    expect(res.inventory.items).toEqual({ rice: 4 });
  });

  it('performs atomic transfer and rolls back on destination full', () => {
    const src: InventoryState = { capacity: 20, items: { packaged_rice: 5 } };
    const fullDst: InventoryState = { capacity: 3, items: { bread: 3 } };

    const fail = transferAtomic(src, fullDst, 'packaged_rice', 2);
    expect(fail.ok).toBe(false);
    expect(fail.error).toBe('CAPACITY_EXCEEDED');
    expect(fail.source.items.packaged_rice).toBe(5);
    expect(fail.destination.items.bread).toBe(3);

    const openDst: InventoryState = { capacity: 10, items: {} };
    const ok = transferAtomic(src, openDst, 'packaged_rice', 2);
    expect(ok.ok).toBe(true);
    expect(ok.source.items.packaged_rice).toBe(3);
    expect(ok.destination.items.packaged_rice).toBe(2);
  });
});
