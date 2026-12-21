export interface InventoryState {
  capacity: number;
  items: Record<string, number>;
}

export type InventoryError =
  | 'INVALID_QUANTITY'
  | 'INSUFFICIENT_ITEMS'
  | 'CAPACITY_EXCEEDED';

export interface InventoryResult {
  ok: boolean;
  inventory: InventoryState;
  error?: InventoryError;
}

/** Starred goods (GDD §13.7) are stored beside the ordinary ones under `<good>*`. */
export const STAR = '*';
export const isSpecial = (itemId: string): boolean => itemId.endsWith(STAR);
export const baseId = (itemId: string): string => (isSpecial(itemId) ? itemId.slice(0, -STAR.length) : itemId);

export function getUsedCapacity(inv: InventoryState): number {
  let total = 0;
  for (const qty of Object.values(inv.items)) {
    total += qty;
  }
  return total;
}

/** Stock of a good, starred included; `<good>*` counts the starred ones alone. */
export function getItemCount(inv: InventoryState, itemId: string): number {
  return (inv.items[itemId] ?? 0) + (isSpecial(itemId) ? 0 : (inv.items[itemId + STAR] ?? 0));
}

/** How many starred units taking `quantity` of a good would have to spend. */
export const specialNeeded = (inv: InventoryState, itemId: string, quantity: number): number =>
  isSpecial(itemId) ? quantity : Math.max(0, Math.min(quantity, getItemCount(inv, itemId)) - (inv.items[itemId] ?? 0));

/** Takes a good, ordinary units first; null when there is not enough. */
export function takeGoods(inv: InventoryState, itemId: string, quantity: number): { inventory: InventoryState; specialUsed: number } | null {
  if (quantity > getItemCount(inv, itemId)) return null;
  const specialUsed = specialNeeded(inv, itemId, quantity);
  const items = { ...inv.items };
  const drop = (key: string, n: number) => {
    if (!n) return;
    items[key] -= n;
    if (!items[key]) delete items[key];
  };
  if (!isSpecial(itemId)) drop(itemId, quantity - specialUsed);
  drop(isSpecial(itemId) ? itemId : itemId + STAR, specialUsed);
  return { inventory: { ...inv, items }, specialUsed };
}

export function canAddItems(inv: InventoryState, quantity: number): boolean {
  if (quantity <= 0 || !Number.isInteger(quantity)) return false;
  return getUsedCapacity(inv) + quantity <= inv.capacity;
}

export function addItems(
  inv: InventoryState,
  itemId: string,
  quantity: number,
): InventoryResult {
  if (quantity <= 0 || !Number.isInteger(quantity)) {
    return { ok: false, inventory: inv, error: 'INVALID_QUANTITY' };
  }
  if (!canAddItems(inv, quantity)) {
    return { ok: false, inventory: inv, error: 'CAPACITY_EXCEEDED' };
  }
  const current = inv.items[itemId] ?? 0;
  return {
    ok: true,
    inventory: {
      ...inv,
      items: {
        ...inv.items,
        [itemId]: current + quantity,
      },
    },
  };
}

export function removeItems(
  inv: InventoryState,
  itemId: string,
  quantity: number,
): InventoryResult {
  if (quantity <= 0 || !Number.isInteger(quantity)) {
    return { ok: false, inventory: inv, error: 'INVALID_QUANTITY' };
  }
  const taken = takeGoods(inv, itemId, quantity);
  return taken ? { ok: true, inventory: taken.inventory } : { ok: false, inventory: inv, error: 'INSUFFICIENT_ITEMS' };
}

export function transferAtomic(
  source: InventoryState,
  destination: InventoryState,
  itemId: string,
  quantity: number,
): {
  ok: boolean;
  source: InventoryState;
  destination: InventoryState;
  error?: InventoryError;
} {
  const removed = removeItems(source, itemId, quantity);
  if (!removed.ok) {
    return { ok: false, source, destination, error: removed.error };
  }
  const added = addItems(destination, itemId, quantity);
  if (!added.ok) {
    return { ok: false, source, destination, error: added.error };
  }
  return {
    ok: true,
    source: removed.inventory,
    destination: added.inventory,
  };
}
