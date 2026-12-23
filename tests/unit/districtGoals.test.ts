/** Every district goal is a real thing to do, not a stand-in (GDD v4 §4.7, task 125). */
import { describe, expect, it } from 'vitest';
import { ECONOMY } from '@/data/balance/economy';
import { districts } from '@/domain/world/districts';
import type { GameState } from '@/domain/world/starterWorld';
import type { PlacedBuilding } from '@/domain/world/types';
import { townState } from '../fixtures/town';

const NOW = new Date(2026, 11, 21, 9).getTime();
const base = (): GameState => ({ ...townState(NOW), level: 50 });
const progress = (s: GameState, id: string) => districts(s).find((d) => d.id === id)!;
const finished = (ids: string[]): GameState['projects'] => Object.fromEntries(ids.map((id) => [id, { koin: 1, goods: {}, materials: {}, done: true }]));
const well = (x: number, y: number): PlacedBuilding => ({ instanceId: `w${x}${y}`, definitionId: 'sumur', originX: x, originY: y, footprint: { width: 1, height: 1 }, level: 1, placedAt: 0, readyAt: 0 });

describe('the goals', () => {
  it('Sawah Utara counts the fields a well waters, not the fields there are', () => {
    const s = base();
    expect(progress(s, 'sawah_utara').done).toBe(0);
    const watered = { ...s, world: { ...s.world, buildings: [...s.world.buildings, well(2, 3)] } };
    expect(progress(watered, 'sawah_utara')).toMatchObject({ done: 6, needed: 12 });
  });

  it('Pasar Lama is three restored stalls, however many orders were sent', () => {
    const s = { ...base(), ordersSent: 5000, projects: finished(['lapak_1', 'lapak_2']) };
    expect(progress(s, 'pasar_lama')).toMatchObject({ done: 2, needed: 3 });
  });

  it('Pelabuhan is the repaired jetty, however much land is open', () => {
    expect(progress(base(), 'pelabuhan')).toMatchObject({ done: 0, needed: 1 });
    expect(progress({ ...base(), projects: finished(['dermaga']) }, 'pelabuhan').done).toBe(1);
  });

  it('Kaki Gunung is three terraces, however many other projects are finished', () => {
    const s = { ...base(), projects: finished(['irigasi', 'jembatan', 'pasar_besar', 'gapura', 'alun_alun', 'stasiun', 'teras_1']) };
    expect(progress(s, 'kaki_gunung')).toMatchObject({ done: 1, needed: 3 });
  });

  it('the stalls, the jetty and the terraces are projects the village can pay for', () => {
    for (const id of ['lapak_1', 'lapak_2', 'lapak_3', 'dermaga', 'teras_1', 'teras_2', 'teras_3']) {
      expect(ECONOMY.projects[id as keyof typeof ECONOMY.projects], id).toBeDefined();
    }
    expect(ECONOMY.projects.lapak_1.level).toBe(ECONOMY.districts.pasar_lama.level);
    expect(ECONOMY.projects.dermaga.level).toBe(ECONOMY.districts.pelabuhan.level);
    expect(ECONOMY.projects.teras_1.level).toBe(ECONOMY.districts.kaki_gunung.level);
  });
});
