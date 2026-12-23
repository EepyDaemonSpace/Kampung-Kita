import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { townState } from '../fixtures/town';

const NOW = 1_700_000_000_000;

/** Plants an empty field and reports it. */
function plant(instant: boolean) {
  const controller = new GameController({ ...townState(NOW), lastSimAt: NOW });
  controller.instant = instant;
  const empty = controller.getState().cropPlots.find((p) => p.status === 'EMPTY')!;
  const result = controller.dispatch({ type: 'PLANT_CROP', buildingInstanceId: empty.buildingInstanceId, cropId: 'padi', timestampMs: NOW });
  expect(result.ok).toBe(true);
  return controller.getState().cropPlots.find((p) => p.buildingInstanceId === empty.buildingInstanceId)!;
}

describe('timers on the dev server', () => {
  it('are over as soon as they start', () => {
    expect(plant(true).status).toBe('READY');
  });

  it('run as usual otherwise', () => {
    expect(plant(false).status).toBe('GROWING');
  });
});
