/** Commands for orders, the train, the truck, the boat and the market. */
import { ECONOMY } from '@/data/balance/economy';
import { marketValue, offerPay, orderPay } from '@/domain/season/fieldRules';
import { hasProject } from '@/domain/projects/projects';
import { addTrust, orderTrust } from '@/domain/trust/trust';
import { recordSale } from '@/domain/market/prices';
import { isBuilt } from '@/domain/town/construction';
import { completeOrder, differentOrder, makeableGoods } from '@/domain/orders/orders';
import { removeItems } from '@/domain/inventory/inventory';
import { loadTruck, sendTruck, swapTruck, unloadTruck } from '@/domain/kereta/truck';
import { sail, unloadBoat } from '@/domain/pinisi/pinisi';
import { createTrain, loadWagon, swapWagon, unloadTrain } from '@/domain/kereta/kereta';
import { progressTask } from '@/domain/tugas/tugas';
import { addPoints } from '@/domain/league/league';
import type { Command, CommandResult, GameController } from '../gameController';

export function onTakeOffer(c: GameController, command: Command<'TAKE_OFFER'>): CommandResult {
  const offer = c.state.market.offers[command.index];
  if (!offer) return { ok: false, error: 'OFFER_NOT_FOUND' };
  if (offer.taken) return { ok: false, error: 'OFFER_TAKEN' };

  let { currency, inventory, materials } = c.state;
  if (offer.kind === 'buy') {
    if (currency < offer.price) return { ok: false, error: 'INSUFFICIENT_CURRENCY' };
    currency -= offer.price;
    materials = { ...materials, [offer.itemId]: (materials[offer.itemId] ?? 0) + offer.quantity };
  } else {
    const removed = removeItems(inventory, offer.itemId, offer.quantity);
    if (!removed.ok) return { ok: false, error: 'INSUFFICIENT_INPUTS' };
    currency += offerPay(c.state, offer);
    inventory = removed.inventory;
  }
  const offers = c.state.market.offers.map((o, i) => (i === command.index ? { ...o, taken: true } : o));
  c.state = { ...c.state, currency, inventory, materials, market: { ...c.state.market, offers } };
  if (offer.kind === 'sell') c.state = recordSale(c.state, offer.itemId, offer.quantity);
  c.notifyState();
  return { ok: true };
}

export function onLoadWagon(c: GameController, command: Command<'LOAD_WAGON'>): CommandResult {
  if (!c.state.train) return { ok: false, error: 'NO_TRAIN' };
  const res = loadWagon(c.state.train, command.index, c.state.inventory, command.timestampMs, hasProject(c.state, 'stasiun') ? ECONOMY.projects.stasiun.tripMinutes : hasProject(c.state, 'jembatan') ? ECONOMY.projects.jembatan.tripMinutes : undefined);
  if (!res.ok) return { ok: false, error: res.error };
  c.state = {
    ...c.state,
    train: res.train,
    inventory: res.inventory,
  };
  if (res.train.returnsAt !== null) c.events.emit({ type: 'TRAIN_SENT' });
  c.state = progressTask(c.state, 'wagons', 1);
  c.notifyState();
  return { ok: true };
}

export function onSwapWagon(c: GameController, command: Command<'SWAP_WAGON'>): CommandResult {
  if (!c.state.train) return { ok: false, error: 'NO_TRAIN' };
  const res = swapWagon(
    c.state.train,
    command.index,
    c.state.orderSeed,
    makeableGoods(c.state),
    c.state.level,
  );
  if (!res.ok) return { ok: false, error: res.error };
  c.state = { ...c.state, train: res.train };
  c.notifyState();
  return { ok: true };
}

export function onUnloadTrain(c: GameController, _command: Command<'UNLOAD_TRAIN'>): CommandResult {
  let after = c.state;
  const { train } = c.state;
  if (!train) return { ok: false, error: 'NO_TRAIN' };
  const res = unloadTrain(train, c.state.orderSeed, c.state.lastSimAt, (w) => {
    // two wagons of one good: the second sells into the drop the first made
    const value = marketValue(after, w.itemId, w.quantity, w.special ?? 0);
    after = recordSale(after, w.itemId, w.quantity);
    return value;
  });
  if (!res.ok) return { ok: false, error: res.error };

  const materials = { ...c.state.materials };
  for (const [id, qty] of Object.entries(res.materials)) materials[id] = (materials[id] ?? 0) + qty;
  c.state = {
    ...c.state,
    currency: c.state.currency + res.koin,
    materials,
    train: createTrain(c.state.orderSeed, train.seq + 1, makeableGoods(c.state), c.state.level, undefined, c.state.lastSimAt),
  };
  c.state = { ...c.state, prices: after.prices };
  c.notifyState();
  return { ok: true };
}

export function onCompleteOrder(c: GameController, command: Command<'COMPLETE_ORDER'>): CommandResult {
  if (!c.state.world.buildings.some((b) => b.definitionId === 'warung' && isBuilt(b, c.state.lastSimAt))) {
    return { ok: false, error: 'NEEDS_WARUNG' };
  }
  const res = completeOrder(
    c.state.orders,
    command.orderId,
    c.state.inventory,
    c.state.lastSimAt,
  );
  if (!res.ok || !res.order) return { ok: false, error: res.error };

  c.state = {
    ...c.state,
    currency: c.state.currency + orderPay(c.state, res.order),
    ordersSent: c.state.ordersSent + 1,
    inventory: res.inventory,
    orders: c.state.orders.filter((o) => o.id !== command.orderId),
  };
  for (const line of res.order.lines) c.state = recordSale(c.state, line.itemId, line.quantity);
  // counted after paying, so the order that earns a level does not get its bonus
  c.state = addPoints(c.state, orderPay(c.state, res.order) / ECONOMY.league.orderKoinPerPoint);
  c.state = addTrust(c.state, res.order.resident, orderTrust(res.order.resident, res.order.lines.map((l) => l.itemId)));
  c.events.emit({ type: 'ORDER_COMPLETED', orderId: command.orderId });
  c.grantXp(res.order.rewardXp);
  c.state = progressTask(c.state, 'orders', 1);
  c.notifyState();
  return { ok: true };
}

export function onLoadTruck(c: GameController, command: Command<'LOAD_TRUCK'>): CommandResult {
  const res = loadTruck(c.state, command.index);
  if (!res.ok) return { ok: false, error: res.error };
  c.state = progressTask(res.state, 'wagons', 1);
  c.notifyState();
  return { ok: true };
}

export function onSendTruck(c: GameController, command: Command<'SEND_TRUCK'>): CommandResult {
  return c.settle(sendTruck(c.state, command.timestampMs));
}

export function onSwapTruck(c: GameController, command: Command<'SWAP_TRUCK'>): CommandResult {
  return c.settle(swapTruck(c.state, command.index));
}

export function onUnloadTruck(c: GameController, _command: Command<'UNLOAD_TRUCK'>): CommandResult {
  return c.settle(unloadTruck(c.state));
}

export function onSail(c: GameController, command: Command<'SAIL'>): CommandResult {
  return c.settle(sail(c.state, command.island, command.timestampMs));
}

export function onUnloadBoat(c: GameController, _command: Command<'UNLOAD_BOAT'>): CommandResult {
  return c.settle(unloadBoat(c.state));
}

export function onSkipOrder(c: GameController, command: Command<'SKIP_ORDER'>): CommandResult {
  const goods = makeableGoods(c.state);
  if (!c.state.orders.some((o) => o.id === command.orderId) || goods.length === 0) {
    return { ok: false, error: 'ORDER_NOT_FOUND' };
  }
  const availableAt = command.timestampMs + ECONOMY.ojek.skipCooldownMinutes * 60_000;
  // the skipped order counts as on the board, so it does not come straight back
  const next = differentOrder(c.state.orderSeed, c.state.orderSeq, goods, c.state.level, c.state.orders);
  const replacement = { ...next.order, availableAt };
  c.state = {
    ...c.state,
    orderSeq: next.seq,
    orders: c.state.orders.map((o) => (o.id === command.orderId ? replacement : o)),
  };
  c.notifyState();
  return { ok: true };
}
