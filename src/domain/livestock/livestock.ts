import { ECONOMY, xpOf } from '@/data/balance/economy';
import { addItems, removeItems, type InventoryState } from '@/domain/inventory/inventory';

export interface LivestockDefinition {
  id: string;
  buildingTypeId: string;
  feedItemId: string;
  feedQuantity: number;
  productItemId: string;
  productQuantity: number;
  durationMs: number;
  xpReward: number;
  unlockLevel: number;
  herdSize: number;
  /** Park animals pay this in koin instead of giving a good. */
  tickets?: number;
}

/** Keyed by the building that houses the animal; built from src/data/balance/economy.json. */
export const STARTER_LIVESTOCK: Record<string, LivestockDefinition> = Object.fromEntries([
  ...Object.values(ECONOMY.park).map((a): [string, LivestockDefinition] => [
    a.building,
    {
      id: a.building,
      buildingTypeId: a.building,
      feedItemId: a.feed,
      feedQuantity: a.feedQty,
      productItemId: 'tiket',
      productQuantity: 1,
      durationMs: a.minutes * 60_000,
      xpReward: Math.round(Math.sqrt(a.minutes)),
      unlockLevel: a.level,
      herdSize: 1,
      tickets: a.tickets,
    },
  ]),
  ...Object.values(ECONOMY.animals).map((a): [string, LivestockDefinition] => [
    a.building,
    {
      id: a.building,
      buildingTypeId: a.building,
      feedItemId: a.feed,
      feedQuantity: 1,
      productItemId: a.gives,
      productQuantity: 1,
      durationMs: a.minutes * 60_000,
      xpReward: xpOf(a.gives),
      unlockLevel: a.level,
      herdSize: a.herd,
    },
  ]),
]);

export type LivestockStatus = 'IDLE' | 'PRODUCING' | 'READY';

export interface Animal {
  status: LivestockStatus;
  startedAt?: number;
  readyAt?: number;
}

export interface LivestockState {
  buildingInstanceId: string;
  definitionId: string;
  animals: Animal[];
}

export function createLivestockState(
  buildingInstanceId: string,
  definitionId: string,
): LivestockState {
  const size = STARTER_LIVESTOCK[definitionId]?.herdSize ?? 0;
  return {
    buildingInstanceId,
    definitionId,
    animals: Array.from({ length: size }, () => ({ status: 'IDLE' as const })),
  };
}

/** Feeds every hungry animal there is feed for (GDD v3 §4.2). */
export function feedHerd(
  herd: LivestockState,
  def: LivestockDefinition | undefined,
  inventory: InventoryState,
  nowMs: number,
): { ok: boolean; livestock: LivestockState; inventory: InventoryState; error?: string } {
  if (!def) return { ok: false, livestock: herd, inventory, error: 'DEFINITION_NOT_FOUND' };

  let nextInventory = inventory;
  let fed = 0;
  const animals = herd.animals.map((animal): Animal => {
    if (animal.status !== 'IDLE') return animal;
    const removed = removeItems(nextInventory, def.feedItemId, def.feedQuantity);
    if (!removed.ok) return animal;
    nextInventory = removed.inventory;
    fed += 1;
    return { status: 'PRODUCING', startedAt: nowMs, readyAt: nowMs + def.durationMs };
  });

  if (fed === 0) {
    const hungry = herd.animals.some((a) => a.status === 'IDLE');
    return {
      ok: false,
      livestock: herd,
      inventory,
      error: hungry ? 'INSUFFICIENT_INPUTS' : 'LIVESTOCK_BUSY',
    };
  }
  return { ok: true, livestock: { ...herd, animals }, inventory: nextInventory };
}

export function advanceLivestock(herd: LivestockState, nowMs: number): LivestockState {
  const due = (a: Animal) => a.status === 'PRODUCING' && a.readyAt !== undefined && nowMs >= a.readyAt;
  if (!herd.animals.some(due)) return herd;
  return { ...herd, animals: herd.animals.map((a) => (due(a) ? { ...a, status: 'READY' } : a)) };
}

/** Collects from every ready animal the lumbung has room for. */
export function collectHerd(
  herd: LivestockState,
  def: LivestockDefinition | undefined,
  inventory: InventoryState,
): {
  ok: boolean;
  livestock: LivestockState;
  inventory: InventoryState;
  xpAwarded: number;
  error?: string;
} {
  const fail = (error: string) => ({ ok: false, livestock: herd, inventory, xpAwarded: 0, error });
  if (!def) return fail('DEFINITION_NOT_FOUND');
  if (!herd.animals.some((a) => a.status === 'READY')) return fail('NOT_READY');

  let nextInventory = inventory;
  let collected = 0;
  const animals = herd.animals.map((animal): Animal => {
    if (animal.status !== 'READY') return animal;
    // ticket money takes no room
    if (!def.tickets) {
      const added = addItems(nextInventory, def.productItemId, def.productQuantity);
      if (!added.ok) return animal;
      nextInventory = added.inventory;
    }
    collected += 1;
    return { status: 'IDLE' };
  });

  if (collected === 0) return fail('CAPACITY_EXCEEDED');
  return {
    ok: true,
    livestock: { ...herd, animals },
    inventory: nextInventory,
    xpAwarded: def.xpReward * collected,
  };
}
