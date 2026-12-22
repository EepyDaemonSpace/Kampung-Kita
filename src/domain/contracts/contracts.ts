/** Bigger, slower orders from neighbours who trust the player (GDD §13.5). Pure. */
import { ECONOMY, priceOf } from '@/data/balance/economy';
import { getItemCount, takeGoods } from '@/domain/inventory/inventory';
import { makeableGoods, random, RESIDENTS } from '@/domain/orders/orders';
import { seasonPrice } from '@/domain/season/season';
import { currentSeason } from '@/domain/season/fieldRules';
import { addTrust, preferred, trustLevel, trustMatters } from '@/domain/trust/trust';
import type { GameState } from '@/domain/world/starterWorld';

const C = ECONOMY.contracts;
const DAY = 86_400_000;

export interface Contract {
  id: string;
  resident: string;
  itemId: string;
  units: number;
  delivered: number;
  /** Starred units among them; they pay more. */
  special?: number;
  days: number;
  /** 0 until accepted. */
  expiresAt: number;
  /** Koin per unit, fixed when accepted. */
  unitPrice: number;
}

/** Starred units count for more. */
const worthUnits = (units: number, special: number) => units + special * (ECONOMY.quality.priceMultiplier - 1);

export type ContractError = 'CONTRACT_NOT_FOUND' | 'CONTRACTS_FULL' | 'INSUFFICIENT_INPUTS';
type Result = { ok: boolean; state: GameState; error?: ContractError };

/**
 * What neighbours are asking for now. Offers are worked out, not stored: the same seed and the
 * same count of past contracts always give the same offer, so a reload cannot reroll one.
 */
export function offersFor(state: GameState): Contract[] {
  if (!trustMatters(state)) return [];
  const can = new Set(makeableGoods(state));
  return RESIDENTS.flatMap((resident, i) => {
    const level = trustLevel(state.trust[resident] ?? 0);
    const likes = preferred(resident).filter((g) => can.has(g));
    if (level < ECONOMY.trust.contractsAtLevel || !likes.length || state.contracts.some((c) => c.resident === resident)) return [];
    const n = state.contractsTaken[resident] ?? 0;
    const next = random(state.orderSeed + (i + 1) * 7919 + n * 104729);
    const itemId = likes[Math.floor(next() * likes.length)];
    const season = currentSeason(state);
    return [{
      id: `contract_${i}_${n}`,
      resident,
      itemId,
      units: (C.unitsByTrust as Record<string, number>)[String(level)],
      delivered: 0,
      days: C.days[Math.floor(next() * C.days.length)],
      expiresAt: 0,
      unitPrice: priceOf(itemId) * (season ? seasonPrice(season, itemId) : 1),
    }];
  });
}

/** Milliseconds left of the early part of an accepted contract's days, 0 once it is over. */
export const contractEarlyLeft = (c: Contract, nowMs: number): number =>
  c.expiresAt === 0 ? 0 : Math.max(0, c.expiresAt - c.days * DAY * (1 - ECONOMY.early.contractShare) - nowMs);

export function acceptContract(state: GameState, id: string): Result {
  const offer = offersFor(state).find((o) => o.id === id);
  if (!offer) return { ok: false, state, error: 'CONTRACT_NOT_FOUND' };
  if (state.contracts.length >= C.maxActive) return { ok: false, state, error: 'CONTRACTS_FULL' };
  const contracts = [...state.contracts, { ...offer, expiresAt: state.lastSimAt + offer.days * DAY }];
  const contractsTaken = { ...state.contractsTaken, [offer.resident]: (state.contractsTaken[offer.resident] ?? 0) + 1 };
  return { ok: true, state: { ...state, contracts, contractsTaken } };
}

/** Hands over up to `quantity` units; the last one pays the whole reward. */
export function deliver(state: GameState, id: string, quantity: number): Result {
  const contract = state.contracts.find((c) => c.id === id);
  if (!contract) return { ok: false, state, error: 'CONTRACT_NOT_FOUND' };
  const give = Math.min(quantity, contract.units - contract.delivered, getItemCount(state.inventory, contract.itemId));
  if (give <= 0) return { ok: false, state, error: 'INSUFFICIENT_INPUTS' };
  const taken = takeGoods(state.inventory, contract.itemId, give)!;
  const inventory = taken.inventory;
  const delivered = contract.delivered + give;
  const special = (contract.special ?? 0) + taken.specialUsed;
  if (delivered < contract.units) {
    const contracts = state.contracts.map((c) => (c.id === id ? { ...c, delivered, special } : c));
    return { ok: true, state: { ...state, inventory, contracts } };
  }

  const materials = { ...state.materials };
  const next = random(state.orderSeed + state.contractsTaken[contract.resident] * 31 + contract.units);
  for (let i = 0; i < C.materials; i++) {
    const material = ECONOMY.barn.materials[Math.floor(next() * ECONOMY.barn.materials.length)];
    materials[material] = (materials[material] ?? 0) + 1;
  }
  // filled in the first part of its days, it pays a little more
  const early = state.lastSimAt <= contract.expiresAt - contract.days * DAY * (1 - ECONOMY.early.contractShare);
  const paid: GameState = {
    ...state,
    inventory,
    materials,
    currency: state.currency + Math.round(contract.unitPrice * worthUnits(contract.units, special) * C.rewardMultiplier * (early ? 1 + ECONOMY.early.bonus : 1)),
    contracts: state.contracts.filter((c) => c.id !== id),
  };
  return { ok: true, state: addTrust(paid, contract.resident, ECONOMY.trust.perContract) };
}

/** A contract that runs out pays for what arrived at the normal price, and costs nothing else. */
export function expireContracts(state: GameState): GameState {
  const over = state.contracts.filter((c) => c.expiresAt <= state.lastSimAt);
  if (!over.length) return state;
  return {
    ...state,
    currency: state.currency + over.reduce((sum, c) => sum + Math.round(c.unitPrice * worthUnits(c.delivered, c.special ?? 0)), 0),
    contracts: state.contracts.filter((c) => c.expiresAt > state.lastSimAt),
  };
}
