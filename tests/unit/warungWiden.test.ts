import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseAndMigrateSave } from '@/persistence/migrations/saveSchema';

/** The fixture saves hold a warung from when it stood on 2x1 tiles. */
const load = (edit: (buildings: Array<Record<string, unknown>>) => void = () => {}) => {
  const raw = JSON.parse(readFileSync('tests/fixtures/save-town.json', 'utf8'));
  edit(raw.state.world.buildings);
  const result = parseAndMigrateSave(raw);
  if (!result.ok) throw new Error(result.error);
  return result.payload.state.world.buildings;
};

describe('a warung saved on 2x1 tiles', () => {
  it('grows to 2x2 where it stands when the tiles beside it are free', () => {
    const warung = load().find((b) => b.definitionId === 'warung')!;
    expect(warung).toMatchObject({ originX: 6, originY: 6, footprint: { width: 2, height: 2 } });
  });

  it('moves to the nearest free plot, never onto a neighbour', () => {
    const buildings = load((list) => {
      list.push({ ...list[0], instanceId: 'neighbour', definitionId: 'deco_tree', originX: 6, originY: 7, footprint: { width: 1, height: 1 } });
    });
    const warung = buildings.find((b) => b.definitionId === 'warung')!;
    expect(warung.footprint).toEqual({ width: 2, height: 2 });
    const covers = warung.originX <= 6 && 6 < warung.originX + 2 && warung.originY <= 7 && 7 < warung.originY + 2;
    expect(covers).toBe(false);
    expect(Math.abs(warung.originX - 6) + Math.abs(warung.originY - 6)).toBeLessThanOrEqual(2);
  });
});
