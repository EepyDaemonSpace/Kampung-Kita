/** Water capacity, the water tower, the clinic, and the alun-alun and festivals as fun (GDD v4 §4.2, §3; plan row 128). */
import { describe, expect, it } from 'vitest';
import { ECONOMY } from '@/data/balance/economy';
import { coverage, needScores } from '@/domain/town/happiness';
import { water, waterFactor } from '@/domain/town/utilities';
import type { GameState } from '@/domain/world/starterWorld';
import type { PlacedBuilding } from '@/domain/world/types';
import { townState } from '../fixtures/town';

const NOW = new Date(2026, 2, 2, 9).getTime(); // a Monday in March: no celebration on
const W = ECONOMY.water;

const building = (definitionId: string, n: number): PlacedBuilding => ({
  instanceId: `${definitionId}_${n}`,
  definitionId,
  originX: n * 2,
  originY: 12,
  footprint: { width: 1, height: 1 },
  placedAt: 0,
  readyAt: 0,
  level: 1,
});
const town = (extra: string[] = [], patch: Partial<GameState> = {}): GameState => {
  const base = townState(NOW);
  const keep = base.world.buildings.filter((b) => b.definitionId !== 'sumur' && b.definitionId !== 'rumah');
  return { ...base, level: 30, lastSimAt: NOW, world: { ...base.world, buildings: [...keep, ...extra.map((id, i) => building(id, i))] }, ...patch };
};

describe('water capacity', () => {
  it('is only asked for from the level it opens', () => {
    const houses = Array.from({ length: 40 }, () => 'rumah');
    expect(waterFactor(town(houses, { level: W.level - 1 }))).toBe(1);
    expect(waterFactor(town(houses, { level: W.level }))).toBe(1 + W.slowWhenShort);
  });

  it('is a base plus each well and each tower, against one draw a home', () => {
    expect(water(town(['rumah', 'rumah'])).demand).toBe(2);
    expect(water(town()).supply).toBe(W.base);
    expect(water(town(['sumur', 'sumur'])).supply).toBe(W.base + 2 * W.perWell);
    expect(water(town(['menara_air'])).supply).toBe(W.base + W.perTower);
  });

  it('slows work by a fifth while the homes draw more than the town has, and never stops it', () => {
    const thirsty = town(Array.from({ length: W.base + 1 }, () => 'rumah'));
    expect(waterFactor(thirsty)).toBe(1 + W.slowWhenShort);
    expect(waterFactor(town(['sumur', ...Array.from({ length: W.base + 1 }, () => 'rumah')]))).toBe(1);
  });

  it('counts only finished buildings', () => {
    const state = town(['sumur']);
    const unfinished = { ...state, world: { ...state.world, buildings: state.world.buildings.map((b) => (b.definitionId === 'sumur' ? { ...b, readyAt: NOW + 1000 } : b)) } };
    expect(water(unfinished).supply).toBe(W.base);
  });
});

describe('what meets a need', () => {
  it('water: a water tower does, as well as a well', () => {
    expect(coverage(town(), 'sumur')).toBe(0);
    expect(coverage(town(['menara_air']), 'sumur')).toBe(100);
    expect(coverage(town(['sumur']), 'sumur')).toBe(100);
  });

  it('health: a clinic does, as well as a posyandu', () => {
    expect(coverage(town(), 'posyandu')).toBe(0);
    expect(coverage(town(['klinik']), 'posyandu')).toBe(100);
    expect(coverage(town(['posyandu']), 'posyandu')).toBe(100);
  });

  it('fun: the finished alun-alun does, and so does a festival while it is on', () => {
    expect(coverage(town(), 'pendopo')).toBe(0);
    expect(coverage(town([], { projects: { alun_alun: { koin: 1, goods: {}, materials: {}, done: true } } }), 'pendopo')).toBe(100);
    const festival = new Date(2026, 7, 17, 9).getTime(); // the independence celebration
    expect(coverage(town([], { lastSimAt: festival }), 'pendopo')).toBe(100);
  });

  it('a need with no building and no festival still scores the unbuilt half', () => {
    const fun = needScores(town()).find((n) => n.need === 'pendopo')!;
    expect(fun.score).toBe(ECONOMY.needs.unbuiltScore);
  });
});
