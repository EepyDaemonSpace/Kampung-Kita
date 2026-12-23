/** The woodcutter's hut grows, and the loggers get new tools (design/gdd/forest-logging.md, the owner's request 2026-12-22). */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY } from '@/data/balance/economy';
import { buyTool, hutSpeed, loggingMs, patchMs, woodcutters, yieldsOf } from '@/domain/forest/logging';
import { canUpgrade } from '@/domain/production/upgrade';
import type { GameState } from '@/domain/world/starterWorld';
import type { PlacedBuilding } from '@/domain/world/types';
import { townState } from '../fixtures/town';

const NOW = 1_000_000;
const F = ECONOMY.forest;
const hut = (level: number, id = 'hut1', readyAt = 0): PlacedBuilding => ({ instanceId: id, definitionId: 'rumah_penebang', originX: 8, originY: 6, footprint: { width: 2, height: 2 }, level, placedAt: 0, readyAt });
const withHuts = (...huts: PlacedBuilding[]): GameState => {
  const base = townState(NOW);
  return { ...base, level: 20, currency: 100_000, materials: { kayu: 100, paku: 20, papan: 20, genteng: 20, parang: 10 }, world: { ...base.world, buildings: [...base.world.buildings.filter((b) => b.definitionId !== 'rumah_penebang'), ...huts] } };
};

describe('upgrading the hut', () => {
  it('works like any production building, and costs the same', () => {
    expect(canUpgrade(hut(1))).toBe(true);
    expect(canUpgrade(hut(5))).toBe(false);
    const c = new GameController(withHuts(hut(1)));
    expect(c.dispatch({ type: 'UPGRADE_BUILDING', buildingInstanceId: 'hut1' })).toMatchObject({ ok: true });
    expect(c.getState().world.buildings.find((b) => b.instanceId === 'hut1')!.level).toBe(2);
  });

  it('cuts the time of every patch, a little more at each level', () => {
    expect(hutSpeed(withHuts().world)).toBe(1);
    expect(hutSpeed(withHuts(hut(1)).world)).toBe(1);
    expect(hutSpeed(withHuts(hut(3)).world)).toBeCloseTo(1 - 2 * F.hut.fasterPerLevel);
    // the best hut counts, not the sum of all of them
    expect(hutSpeed(withHuts(hut(2, 'a'), hut(4, 'b')).world)).toBeCloseTo(1 - 3 * F.hut.fasterPerLevel);
  });

  it('shortens the real chopping time', () => {
    const [plain, grown] = [withHuts(hut(1)), withHuts(hut(5))];
    expect(patchMs(grown, 'pohon')).toBeLessThan(patchMs(plain, 'pohon'));
    expect(patchMs(plain, 'pohon')).toBe(loggingMs('pohon', plain.axe));
  });

  it('adds a logger with every upgrade, and keeps to the most loggers there may be', () => {
    const one = woodcutters(withHuts(hut(1)).world);
    for (const level of [2, 3, 4, 5]) expect(woodcutters(withHuts(hut(level)).world)).toBe(one + level - 1);
    const crowd = withHuts(hut(5, 'a'), hut(5, 'b'), hut(5, 'c'), hut(5, 'd'), hut(5, 'e'));
    expect(woodcutters(crowd.world, true)).toBe(F.woodcuttersMax);
  });

  it('keeps a hut\'s own cutter while it is upgraded, and gives the extra ones back when it is done', () => {
    const going = withHuts(hut(5, 'a', NOW + 60_000)).world;
    expect(woodcutters(going, false, NOW)).toBe(F.woodcutters + 1);
    expect(woodcutters(going, false, NOW + 60_000)).toBe(F.woodcutters + 1 + F.hut.extraAtLevels.length);
  });
});

describe('new tools', () => {
  it('are made at a hut: without one nothing can be bought', () => {
    expect(buyTool(withHuts(), 'gergaji')).toEqual({ ok: false, error: 'NEEDS_HUT' });
    expect(buyTool(withHuts(hut(1)), 'gergaji').ok).toBe(true);
  });

  it('are bought once, for their price, and refuse an unknown name', () => {
    const first = buyTool(withHuts(hut(1)), 'gergaji');
    expect(first.ok && first.state.tools).toEqual(['gergaji']);
    if (!first.ok) return;
    expect(first.state.materials.kayu).toBe(100 - F.tools.gergaji.cost.kayu);
    expect(buyTool(first.state, 'gergaji')).toEqual({ ok: false, error: 'TOOL_OWNED' });
    expect(buyTool(withHuts(hut(1)), 'pedang')).toEqual({ ok: false, error: 'UNKNOWN_TOOL' });
    expect(buyTool({ ...withHuts(hut(1)), materials: {} }, 'linggis')).toEqual({ ok: false, error: 'INSUFFICIENT_INPUTS' });
  });

  it('the saw gives more wood from trees, and nothing else changes', () => {
    const base = withHuts(hut(1));
    const sawn = { ...base, tools: ['gergaji'] };
    expect(yieldsOf(sawn, 'pohon').kayu).toBe(F.patches.pohon.yields.kayu + F.tools.gergaji.yieldPlus);
    expect(yieldsOf(sawn, 'pohon_tua').kayu).toBe(F.patches.pohon_tua.yields.kayu + F.tools.gergaji.yieldPlus);
    expect(yieldsOf(sawn, 'semak')).toEqual(F.patches.semak.yields);
    expect(yieldsOf(base, 'pohon')).toEqual(F.patches.pohon.yields);
  });

  it('the crowbar makes stone quicker and gives more of it', () => {
    const base = withHuts(hut(1));
    const barred = { ...base, tools: ['linggis'] };
    expect(patchMs(barred, 'batu')).toBeCloseTo(patchMs(base, 'batu') * (1 - F.tools.linggis.faster));
    expect(patchMs(barred, 'pohon')).toBe(patchMs(base, 'pohon'));
    expect(yieldsOf(barred, 'batu').batu).toBe(F.patches.batu.yields.batu + F.tools.linggis.yieldPlus);
  });

  it('are bought with a command, and kept in the save', () => {
    const c = new GameController(withHuts(hut(1)));
    expect(c.dispatch({ type: 'BUY_TOOL', toolId: 'linggis' })).toMatchObject({ ok: true });
    expect(c.getState().tools).toEqual(['linggis']);
    expect(c.dispatch({ type: 'BUY_TOOL', toolId: 'linggis' })).toMatchObject({ ok: false, error: 'TOOL_OWNED' });
  });
});
