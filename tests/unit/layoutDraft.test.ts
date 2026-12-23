import { describe, expect, it } from 'vitest';
import { cancelDraft, move, openDraft, redo, turn, undo, type Draft } from '@/domain/world/layout';
import { townState } from '../fixtures/town';

const NOW = 1000;
const MILL = 'bldg_9'; // 2x2 at (1, 6)
const HOUSE = 'bldg_7';
const open = () => openDraft(townState(NOW).world);
const at = (d: Draft, id: string) => d.world.buildings.find((b) => b.instanceId === id)!;
const done = (step: ReturnType<typeof move>) => {
  if (!step.ok) throw new Error(step.error);
  return step.draft;
};

describe('layout draft (GDD v4 §4.11)', () => {
  it('moves and turns, leaving the town it was opened from alone', () => {
    const world = townState(NOW).world;
    const before = JSON.stringify(world);
    const moved = done(move(openDraft(world), MILL, 8, 7, NOW));
    expect(at(moved, MILL)).toMatchObject({ originX: 8, originY: 7 });
    expect(at(done(turn(moved, MILL, NOW)), MILL).flipped).toBe(true);
    expect(JSON.stringify(world)).toBe(before);
  });

  it('refuses with the reason, and changes nothing', () => {
    const d = open();
    const house = at(d, HOUSE);
    expect(move(d, MILL, house.originX, house.originY, NOW)).toEqual({ ok: false, error: 'COLLISION' });
    expect(move(d, 'nothing', 0, 0, NOW)).toEqual({ ok: false, error: 'BUILDING_NOT_FOUND' });
    const building = { ...d, world: { ...d.world, buildings: d.world.buildings.map((b) => (b.instanceId === MILL ? { ...b, readyAt: NOW + 1 } : b)) } };
    expect(move(building, MILL, 8, 7, NOW)).toEqual({ ok: false, error: 'UNDER_CONSTRUCTION' });
  });

  it('undoes and redoes to the same layout, and a new step drops what was undone', () => {
    const moved = done(move(open(), MILL, 8, 7, NOW));
    expect(undo(open())).toEqual(open());
    expect(redo(undo(moved))).toEqual(moved);
    expect(done(turn(undo(moved), MILL, NOW)).future).toEqual([]);
  });

  it('remembers thirty steps, and cancel still returns to the very start', () => {
    let d = open();
    const start = JSON.stringify(d.world);
    for (let i = 0; i < 35; i++) d = done(turn(d, MILL, NOW));
    expect(d.past).toHaveLength(30);
    expect(JSON.stringify(cancelDraft(d))).toBe(start);
  });
});
