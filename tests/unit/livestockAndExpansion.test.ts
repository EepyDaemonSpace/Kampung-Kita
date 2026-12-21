import { describe, expect, it } from 'vitest';
import v3 from '../fixtures/save-v3.json';
import { GameController } from '@/application/controllers/gameController';
import { townState as createInitialGameState } from '../fixtures/town';
import {
  CURRENT_SAVE_SCHEMA_VERSION,
  parseAndMigrateSave,
} from '@/persistence/migrations/saveSchema';

describe('removal and v1->v2 migration', () => {
  it('safely removes empty buildings, refunding half', () => {
    const controller = new GameController({
      ...createInitialGameState(1000),
      currency: 1000,
      level: 5,
    });
    const initialCount = controller.getState().world.buildings.length;
    const placed = controller.dispatch({
      type: 'PLACE_BUILDING',
      definitionId: 'deco_tree',
      originX: 3,
      originY: 0,
      timestampMs: 1000,
    });
    expect(placed.ok).toBe(true);

    const removed = controller.dispatch({
      type: 'REMOVE_BUILDING',
      buildingInstanceId: placed.building!.instanceId,
    });
    expect(removed.ok).toBe(true);
    expect(controller.getState().currency).toBe(980); // 1000 - 40 + 20 refund
    expect(controller.getState().world.buildings).toHaveLength(initialCount);
  });

  it('migrates v1 save payload to the current schema seamlessly', () => {
    const v1 = structuredClone(v3) as { schemaVersion: number; state: Record<string, unknown> };
    v1.schemaVersion = 1;
    delete v1.state.livestock;
    delete v1.state.orders;

    const migrated = parseAndMigrateSave(v1);
    expect(migrated.ok).toBe(true);
    if (migrated.ok) {
      expect(migrated.payload.schemaVersion).toBe(CURRENT_SAVE_SCHEMA_VERSION);
      expect(migrated.payload.state.livestock).toEqual([]);
      expect(migrated.payload.state.orders).toEqual([]); // the controller fills the board
    }
  });
});
