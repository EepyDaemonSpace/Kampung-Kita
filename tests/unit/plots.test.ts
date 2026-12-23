/** Buildings placed on a smaller plot than they now stand on grow into the bigger one when there is room (plan row 112). */
import { describe, expect, it } from 'vitest';
import { growPlots } from '@/domain/world/plots';
import type { GameState } from '@/domain/world/starterWorld';
import type { PlacedBuilding } from '@/domain/world/types';
import { townState } from '../fixtures/town';

const NOW = new Date(2026, 2, 4, 9).getTime();
const place = (definitionId: string, originX: number, originY: number, width: number, height: number): PlacedBuilding => ({
  instanceId: `${definitionId}_${originX}_${originY}`, definitionId, originX, originY, footprint: { width, height }, placedAt: 0, readyAt: 0, level: 1,
});
/** A town with all of the first 40 x 40 tiles open and grassy, holding only what is given. */
const town = (...buildings: PlacedBuilding[]): GameState => {
  const base = townState(NOW);
  const size = 40;
  const unlocked = base.world.unlockedCells.map((row, y) => row.map((c, x) => (x < size && y < size ? true : c)));
  const terrain = base.world.terrain.map((row, y) => row.map((c, x) => (x < size && y < size ? 'grass' : c)));
  return { ...base, world: { ...base.world, unlockedCells: unlocked, terrain, buildings } };
};
const footprintOf = (state: GameState, id: string) => state.world.buildings.find((b) => b.definitionId === id)!.footprint;

describe('growing into a bigger plot', () => {
  it('a 2x2 school becomes 4x4 when the rows and columns beside it are free', () => {
    expect(footprintOf(growPlots(town(place('sekolah', 20, 20, 2, 2))), 'sekolah')).toEqual({ width: 4, height: 4 });
  });

  it('takes the biggest plot that fits: 3x3 when the fourth row is taken', () => {
    const blocked = town(place('sekolah', 20, 20, 2, 2), place('rumah', 23, 20, 2, 2));
    expect(footprintOf(growPlots(blocked), 'sekolah')).toEqual({ width: 3, height: 3 });
  });

  it('the village hall and the Rumah Lurah grow the same way', () => {
    const grown = growPlots(town(place('balai_desa', 10, 10, 2, 2), place('rumah_lurah', 25, 25, 2, 2)));
    expect(footprintOf(grown, 'balai_desa')).toEqual({ width: 4, height: 4 });
    expect(footprintOf(grown, 'rumah_lurah')).toEqual({ width: 3, height: 3 });
  });

  it('stays as it is when a neighbour stands in the way, and is tried again later', () => {
    const blocked = town(place('sekolah', 20, 20, 2, 2), place('rumah', 22, 20, 2, 2));
    expect(footprintOf(growPlots(blocked), 'sekolah')).toEqual({ width: 2, height: 2 });
    const cleared = { ...blocked, world: { ...blocked.world, buildings: blocked.world.buildings.filter((b) => b.definitionId !== 'rumah') } };
    expect(footprintOf(growPlots(cleared), 'sekolah')).toEqual({ width: 4, height: 4 });
  });

  it('stays as it is when the land beside it is not open', () => {
    const state = town(place('sekolah', 20, 20, 2, 2));
    const locked = state.world.unlockedCells.map((row, y) => row.map((c, x) => (x === 22 && y === 21 ? false : c)));
    expect(footprintOf(growPlots({ ...state, world: { ...state.world, unlockedCells: locked } }), 'sekolah')).toEqual({ width: 2, height: 2 });
  });

  it('never grows over a road, which placement itself refuses', () => {
    const state = town(place('gardu', 20, 20, 2, 2));
    const road = state.world.terrain.map((row, y) => row.map((c, x) => (x === 22 && y === 20 ? 'road' : c)));
    expect(footprintOf(growPlots({ ...state, world: { ...state.world, terrain: road } }), 'gardu')).toEqual({ width: 2, height: 2 });
  });

  it('takes back a plot that grew over a road before this rule, down to the biggest that is clear', () => {
    const state = town(place('gardu', 20, 20, 3, 3));
    const road = state.world.terrain.map((row, y) => row.map((c, x) => (x === 22 && y === 21 ? 'road' : c)));
    expect(footprintOf(growPlots({ ...state, world: { ...state.world, terrain: road } }), 'gardu')).toEqual({ width: 2, height: 2 });
  });

  it('leaves a plot that is clear of roads alone, however big', () => {
    const state = town(place('sekolah', 20, 20, 4, 4));
    expect(growPlots(state)).toBe(state);
  });

  it('leaves a plot that is already big enough, and an ordinary house, alone', () => {
    const state = town(place('sekolah', 20, 20, 4, 4), place('rumah', 30, 30, 2, 2));
    expect(growPlots(state)).toBe(state);
  });
});
