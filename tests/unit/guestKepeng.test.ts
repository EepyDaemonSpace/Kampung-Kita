/** Kepeng from playing goes to accounts only; a guest keeps what they already had. */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY } from '@/data/balance/economy';
import { xpToReach } from '@/data/balance/progression';
import { createInitialGameState } from '@/domain/world/starterWorld';

const town = (guest: boolean) => {
  const c = new GameController({ ...createInitialGameState(0), kepeng: 7 });
  c.earnsKepeng = !guest;
  return c;
};
const levelUp = (c: GameController) => {
  c.grantXp(xpToReach(3));
  c.notifyState();
};

describe('kepeng from progression', () => {
  it('is paid to a signed-in player', () => {
    const c = town(false);
    levelUp(c);
    expect(c.getState().kepeng).toBeGreaterThan(7);
  });

  it('is not paid to a guest, who still levels up and keeps what they had', () => {
    const c = town(true);
    levelUp(c);
    expect(c.getState().level).toBeGreaterThan(1);
    expect(c.getState().kepeng).toBe(7);
  });

  it('takes a loaded purse as it is, and lets a guest spend it', () => {
    const c = town(true);
    c.dispatch({ type: 'HYDRATE_STATE', state: { ...createInitialGameState(0), kepeng: 500 } });
    expect(c.getState().kepeng).toBe(500);
    c.dispatch({ type: 'HYDRATE_STATE', state: { ...c.getState(), kepeng: 100 } });
    levelUp(c);
    expect(c.getState().kepeng).toBe(100);
  });

  it('leaves the dev server top up working', () => {
    const c = town(true);
    c.instant = true;
    c.dispatch({ type: 'TOP_UP', pack: 0 });
    expect(c.getState().kepeng).toBe(7 + ECONOMY.store.packs[0].kepeng);
  });
});
