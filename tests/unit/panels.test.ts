/** One dialog at a time (GDD v4 §8): selecting a building puts every other panel away. */
import { beforeEach, describe, expect, it } from 'vitest';
import { useGameStore } from '@/ui/stores/useGameStore';

const closed = { buildMenuOpen: false, inventoryOpen: false, ordersOpen: false, townOpen: false, cloudOpen: false, settingsOpen: false };

describe('the building sheet and the other panels', () => {
  beforeEach(() => useGameStore.setState({ ...closed, selectedTile: null, selectedBuildingInstanceId: null }));

  it('closes whichever panel was open when a building is tapped', () => {
    for (const open of ['buildMenuOpen', 'inventoryOpen', 'ordersOpen', 'townOpen', 'cloudOpen', 'settingsOpen'] as const) {
      useGameStore.setState({ ...closed, [open]: true });
      useGameStore.getState().setSelectedTile({ x: 1, y: 1 }, 'bldg_2');
      expect(useGameStore.getState()).toMatchObject({ ...closed, selectedBuildingInstanceId: 'bldg_2' });
    }
  });

  it('leaves an open panel alone when the tap lands on bare ground', () => {
    useGameStore.setState({ ...closed, inventoryOpen: true });
    useGameStore.getState().setSelectedTile({ x: 3, y: 3 }, null);
    expect(useGameStore.getState().inventoryOpen).toBe(true);
  });
});
