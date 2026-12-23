/** The eras give the village what the table says (GDD v4 §4.3, task 126). */
import { describe, expect, it } from 'vitest';
import { ECONOMY } from '@/data/balance/economy';
import { truckCrates } from '@/domain/kereta/kereta';
import { townState } from '../fixtures/town';

const NOW = 1_000_000;
const done = { koin: 1, goods: {}, materials: {}, done: true };

describe('the Stasiun Besar', () => {
  it('adds a second truck route: more crates, once it is built', () => {
    expect(truckCrates(townState(NOW))).toBe(ECONOMY.truk.crates);
    expect(truckCrates({ ...townState(NOW), projects: { stasiun: done } })).toBe(ECONOMY.truk.crates + ECONOMY.eras.stasiunCrates);
  });
});
