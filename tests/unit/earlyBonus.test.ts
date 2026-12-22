/** Sending a trip off early pays a little more (GDD v4 §4.4, plan row 127). */
import { describe, expect, it } from 'vitest';
import { GameController, type GameCommand } from '@/application/controllers/gameController';
import { ECONOMY } from '@/data/balance/economy';
import { offersFor } from '@/domain/contracts/contracts';
import { createInitialGameState, type GameState } from '@/domain/world/starterWorld';
import { townState } from '../fixtures/town';
import { createSavePayload, parseAndMigrateSave } from '@/persistence/migrations/saveSchema';

const NOW = new Date(2026, 2, 2, 8).getTime();
const MIN = 60_000;
const E = ECONOMY.early;

/** A town whose convoys have arrived: they come in with the first command the town gets. */
const start = (patch: Partial<GameState> = {}) => {
  const c = new GameController({
    ...createInitialGameState(NOW),
    level: 50,
    currency: 100_000,
    population: 120,
    materials: { kayu: 999, bambu: 999, batu: 999, paku: 99, papan: 99, genteng: 99 },
    inventory: { capacity: 2000, items: {} },
    trust: { 'Bu Sari': 60, 'Pak Made': 60 },
    ...patch,
  });
  c.dispatch({ type: 'PLACE_BUILDING', definitionId: 'sawah', originX: 0, originY: 0, timestampMs: NOW });
  return c;
};
const run = (c: GameController, command: GameCommand) => c.dispatch(command);
const later = (c: GameController, ms: number) => c.dispatch({ type: 'ADVANCE_TIME', nowMs: c.getState().lastSimAt + ms });
const stock = (c: GameController, items: Record<string, number>) =>
  c.dispatch({ type: 'HYDRATE_STATE', state: { ...c.getState(), inventory: { capacity: 2000, items: { ...c.getState().inventory.items, ...items } } } });

/** The koin one train trip pays when its last wagon goes on `after` ms into the trip. */
const trainPay = (after: number) => {
  const c = start({ level: 5 });
  stock(c, Object.fromEntries(c.getState().train!.wagons.map((w) => [w.itemId, 100])));
  later(c, after);
  c.getState().train!.wagons.forEach((_, index) => run(c, { type: 'LOAD_WAGON', index, timestampMs: c.getState().lastSimAt }));
  later(c, ECONOMY.kereta.tripMinutes * MIN);
  const before = c.getState().currency;
  expect(run(c, { type: 'UNLOAD_TRAIN' }).ok).toBe(true);
  return c.getState().currency - before;
};

const truckPay = (after: number) => {
  const c = start({ level: 21 });
  stock(c, Object.fromEntries(c.getState().truck!.wagons.map((w) => [w.itemId, 200])));
  later(c, after);
  for (let index = 0; index < ECONOMY.truk.minToLeave; index++) run(c, { type: 'LOAD_TRUCK', index });
  expect(run(c, { type: 'SEND_TRUCK', timestampMs: c.getState().lastSimAt }).ok).toBe(true);
  later(c, ECONOMY.truk.tripMinutes * MIN);
  const before = c.getState().currency;
  expect(run(c, { type: 'UNLOAD_TRUCK' }).ok).toBe(true);
  return c.getState().currency - before;
};

describe('the train', () => {
  it('pays the early bonus when it leaves within the window, and the plain price after', () => {
    const early = trainPay(E.trainMinutes * MIN - 1);
    const late = trainPay(E.trainMinutes * MIN + 1);
    expect(Math.abs(early - Math.round(late * (1 + E.bonus)))).toBeLessThanOrEqual(1);
  });

  it('opens a new window with each trip, and keeps it through a save', () => {
    const c = start({ level: 5 });
    expect(c.getState().train!.openedAt).toBe(NOW);
    later(c, 5 * MIN);
    const saved = parseAndMigrateSave(JSON.parse(JSON.stringify(createSavePayload(c.getState(), 1, NOW))));
    expect(saved.ok && saved.payload.state.train!.openedAt).toBe(NOW);
  });

  it('an old save without a window gets no bonus and loses nothing', () => {
    const c = start({ level: 5 });
    const { openedAt: _gone, ...bare } = c.getState().train!;
    run(c, { type: 'HYDRATE_STATE', state: { ...c.getState(), train: bare, inventory: { capacity: 2000, items: Object.fromEntries(bare.wagons.map((w) => [w.itemId, 100])) } } });
    bare.wagons.forEach((_, index) => run(c, { type: 'LOAD_WAGON', index, timestampMs: c.getState().lastSimAt }));
    expect(c.getState().train!.early).toBeFalsy();
  });
});

describe('the truck', () => {
  it('pays the early bonus when it is sent within its window', () => {
    const early = truckPay(E.truckMinutes * MIN - 1);
    const late = truckPay(E.truckMinutes * MIN + 1);
    expect(Math.abs(early - Math.round(late * (1 + E.bonus)))).toBeLessThanOrEqual(1);
  });
});

describe('the pinisi', () => {
  /** Two voyages: the first has no window, the second is sent `gap` ms after the boat came home. */
  const goodsOfSecondVoyage = (gap: number) => {
    const c = start();
    const isle = ECONOMY.islands.bali;
    stock(c, { beras: 40, telur: 40 });
    run(c, { type: 'SAIL', island: 'bali', timestampMs: c.getState().lastSimAt });
    later(c, isle.hours * 3_600_000);
    run(c, { type: 'UNLOAD_BOAT' });
    expect(c.getState().voyage).toBeNull();
    later(c, gap);
    const before = c.getState().inventory.items[isle.gives] ?? 0;
    expect(run(c, { type: 'SAIL', island: 'bali', timestampMs: c.getState().lastSimAt }).ok).toBe(true);
    later(c, isle.hours * 3_600_000);
    expect(run(c, { type: 'UNLOAD_BOAT' }).ok).toBe(true);
    return (c.getState().inventory.items[isle.gives] ?? 0) - before;
  };

  it('brings a little more when it sails soon after it came home', () => {
    const plain = ECONOMY.islands.bali.qty;
    expect(goodsOfSecondVoyage(E.boatMinutes * MIN + 1)).toBe(plain);
    expect(goodsOfSecondVoyage(E.boatMinutes * MIN - 1)).toBe(plain + Math.max(1, Math.round(plain * E.bonus)));
  });

  it('the very first voyage has no window', () => {
    const c = start();
    stock(c, { beras: 40, telur: 40 });
    run(c, { type: 'SAIL', island: 'bali', timestampMs: c.getState().lastSimAt });
    expect(c.getState().voyage!.early).toBeFalsy();
  });
});

describe('contracts', () => {
  it('pay the bonus when filled within the first part of their days', () => {
    const koinFor = (wait: number) => {
      const c = new GameController({ ...townState(NOW), level: 8, trust: { 'Bu Sari': 40, 'Pak Made': 40, 'Mbah Yem': 40 }, inventory: { capacity: 200, items: { beras: 80, padi: 80 } } });
      const offer = offersFor(c.getState())[0];
      expect(run(c, { type: 'ACCEPT_CONTRACT', id: offer.id }).ok).toBe(true);
      const contract = c.getState().contracts[0];
      later(c, wait);
      const before = c.getState().currency;
      expect(run(c, { type: 'DELIVER_CONTRACT', id: contract.id, quantity: contract.units }).ok).toBe(true);
      return { koin: c.getState().currency - before, days: contract.days };
    };
    const early = koinFor(0);
    const lateWait = Math.floor(early.days * 86_400_000 * ECONOMY.early.contractShare) + 1000;
    const late = koinFor(lateWait);
    expect(early.days).toBe(late.days);
    expect(Math.abs(early.koin - Math.round(late.koin * (1 + E.bonus)))).toBeLessThanOrEqual(1);
  });
});
