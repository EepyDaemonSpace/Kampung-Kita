import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { LEVEL_XP } from '@/data/balance/economy';
import type { GameState } from '@/domain/world/starterWorld';
import { townState as createInitialGameState } from '../fixtures/town';
import type { DomainEvent } from '@/application/events/eventBus';

const T = 1_000_000;

function start(patch: Partial<GameState> = {}) {
  const controller = new GameController({ ...createInitialGameState(T), ...patch });
  const events: DomainEvent[] = [];
  controller.events.subscribe((e) => events.push(e));
  return { controller, events };
}
const harvestOne = (c: GameController) =>
  c.dispatch({ type: 'HARVEST_CROP', buildingInstanceId: 'bldg_2' });
const levelUps = (events: DomainEvent[]) => events.filter((e) => e.type === 'LEVEL_UP');

describe('levels and unlocks (GDD v3 §4.9)', () => {
  it('pays 50 koin per level reached, once, and names what opened', () => {
    // one padi harvest is 2 XP: one short of level 3
    const { controller, events } = start({ level: 2, xp: LEVEL_XP[2] - 1 });
    harvestOne(controller);
    expect(controller.getState().level).toBe(3);
    expect(controller.getState().currency).toBe(300 + 150);
    expect(levelUps(events)).toEqual([
      { type: 'LEVEL_UP', newLevel: 3, rewardKoin: 150, materials: { papan: 1, parang: 1 }, unlocked: ['pakan_ayam', 'ayam', 'pabrik_pakan', 'pos_ronda', 'tugas_harian'] },
    ]);
    controller.dispatch({ type: 'HARVEST_CROP', buildingInstanceId: 'bldg_3' });
    expect(controller.getState().currency).toBe(450);
  });

  it('pays every level when one reward jumps several', () => {
    const { controller, events } = start({
      xp: 0,
      inventory: { capacity: 50, items: { padi: 50 } },
      orders: [
        { id: 'big', resident: 'Bu Sari', lines: [{ itemId: 'padi', quantity: 1 }], rewardCurrency: 0, rewardXp: LEVEL_XP[3], availableAt: 0 },
      ],
    });
    controller.dispatch({ type: 'COMPLETE_ORDER', orderId: 'big' });
    expect(controller.getState().level).toBe(4);
    expect(levelUps(events)).toHaveLength(3);
    expect(controller.getState().currency).toBe(300 + 100 + 150 + 200);
  });

  it('refuses locked crops, recipes and buildings', () => {
    const { controller } = start({ currency: 5000, inventory: { capacity: 50, items: { padi: 5, jagung: 5 } } });
    expect(
      controller.dispatch({ type: 'PLANT_CROP', buildingInstanceId: 'bldg_6', cropId: 'kopi', timestampMs: T }).error,
    ).toBe('LOCKED');
    expect(
      controller.dispatch({ type: 'START_PRODUCTION', buildingInstanceId: 'bldg_9', recipeId: 'tepung_beras', timestampMs: T }).error,
    ).toBe('LOCKED');
    expect(
      controller.dispatch({ type: 'PLACE_BUILDING', definitionId: 'kandang_ayam', originX: 8, originY: 8, timestampMs: T }).error,
    ).toBe('LOCKED');
  });
});
