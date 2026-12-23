import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { addStep, openDraft, preview, redo, undo, type Draft, type LayoutStep } from '@/application/layoutDraft';
import type { GameState } from '@/domain/world/starterWorld';
import { createSavePayload, parseAndMigrateSave } from '@/persistence/migrations/saveSchema';
import { townState } from '../fixtures/town';

const NOW = 1_700_000_000_000;
const MILL = 'bldg_9'; // 2x2 at (1, 6)
const HOUSE = 'bldg_7';
const town = (): GameState => ({ ...townState(NOW), lastSimAt: NOW });
const move = (id: string, originX: number, originY: number): LayoutStep => ({ type: 'MOVE_BUILDING', buildingInstanceId: id, originX, originY });
const turn: LayoutStep = { type: 'ROTATE_BUILDING', buildingInstanceId: MILL };
const at = (s: GameState, id: string) => s.world.buildings.find((b) => b.instanceId === id);
function drafted(state: GameState, ...steps: LayoutStep[]): Draft {
  return steps.reduce((d, s) => {
    const res = addStep(state, d, s);
    if (!res.ok) throw new Error(res.error);
    return res.draft;
  }, openDraft());
}

describe('layout draft (GDD v4 §4.11)', () => {
  it('shows the steps without touching the town, so cancel is just dropping it', () => {
    const state = town();
    const before = JSON.stringify(state);
    const seen = preview(state, drafted(state, move(MILL, 8, 7), { type: 'STORE_BUILDING', buildingInstanceId: HOUSE }));
    expect(at(seen, MILL)).toMatchObject({ originX: 8, originY: 7 });
    expect(seen.stored).toHaveLength(1);
    expect(JSON.stringify(state)).toBe(before);
  });

  it('refuses with the reason, and keeps the draft as it was', () => {
    const state = town();
    const house = at(state, HOUSE)!;
    expect(addStep(state, openDraft(), move(MILL, house.originX, house.originY))).toEqual({ ok: false, error: 'COLLISION' });
    state.world.buildings = state.world.buildings.map((b) => (b.instanceId === MILL ? { ...b, readyAt: NOW + 1 } : b));
    expect(addStep(state, openDraft(), move(MILL, 8, 7))).toEqual({ ok: false, error: 'UNDER_CONSTRUCTION' });
  });

  it('undoes and redoes, thirty deep, and a new step drops what was undone', () => {
    const state = town();
    const moved = drafted(state, move(MILL, 8, 7));
    expect(redo(undo(moved))).toEqual(moved);
    expect(drafted(state, turn).future).toEqual([]);
    let deep = drafted(state, ...Array.from({ length: 35 }, () => turn));
    for (let i = 0; i < 40; i++) deep = undo(deep);
    expect(deep.steps).toHaveLength(5);
  });
});

describe('committing a layout', () => {
  const steps = [move(MILL, 8, 7), { type: 'STORE_BUILDING', buildingInstanceId: HOUSE } as LayoutStep];

  it('applies every step, tells the screen once, and survives a reload', () => {
    const c = new GameController(town());
    let told = 0;
    c.subscribeState(() => told++);
    expect(c.dispatch({ type: 'COMMIT_LAYOUT', steps })).toEqual({ ok: true });
    expect(told).toBe(1);
    const res = parseAndMigrateSave(createSavePayload(c.getState() as GameState, 1, NOW));
    expect(res.ok && res.payload.state.world.buildings).toEqual(c.getState().world.buildings);
    expect(res.ok && res.payload.state.stored).toEqual(c.getState().stored);
  });

  it('applies nothing when one step is refused', () => {
    const c = new GameController(town());
    const before = JSON.stringify(c.getState());
    expect(c.dispatch({ type: 'COMMIT_LAYOUT', steps: [...steps, move('nothing', 0, 0)] })).toMatchObject({ ok: false });
    expect(JSON.stringify(c.getState())).toBe(before);
  });

  it('is undone whole within ten seconds, money included', () => {
    const start = { ...town(), level: 30, population: 30, currency: 9_999 };
    const c = new GameController(start);
    const before = c.getState();
    expect(c.dispatch({ type: 'COMMIT_LAYOUT', steps: [...steps, { type: 'SELL_BUILDING', buildingInstanceId: MILL }] }).ok).toBe(true);
    c.dispatch({ type: 'ADVANCE_TIME', nowMs: NOW + 5000 });
    expect(c.dispatch({ type: 'UNDO_REMOVE' })).toEqual({ ok: true });
    const after = c.getState();
    expect(after.world.buildings).toEqual(before.world.buildings);
    expect([after.stored, after.currency, after.population]).toEqual([before.stored, before.currency, before.population]);
    expect(after.factories.map((f) => f.buildingInstanceId)).toContain(MILL);
  });

  it('can no longer be undone once something else was done, or after ten seconds', () => {
    const c = new GameController(town());
    c.dispatch({ type: 'COMMIT_LAYOUT', steps });
    c.dispatch({ type: 'ROTATE_BUILDING', buildingInstanceId: MILL });
    expect(c.dispatch({ type: 'UNDO_REMOVE' })).toMatchObject({ ok: false, error: 'NOTHING_TO_UNDO' });
    const late = new GameController(town());
    late.dispatch({ type: 'COMMIT_LAYOUT', steps });
    late.dispatch({ type: 'ADVANCE_TIME', nowMs: NOW + 11_000 });
    expect(late.dispatch({ type: 'UNDO_REMOVE' })).toMatchObject({ ok: false, error: 'NOTHING_TO_UNDO' });
  });
});
