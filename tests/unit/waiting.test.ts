import { describe, expect, it } from 'vitest';
import { waiting } from '@/domain/town/waiting';
import { townState } from '../fixtures/town';

describe('what is waiting for the player', () => {
  it('lists empty fields, hungry animals and idle workshops that are finished being built', () => {
    const state = townState(1000);
    const coop = { ...state.world.buildings[0], instanceId: 'coop', definitionId: 'kandang_ayam' };
    state.world.buildings.push(coop);
    state.livestock = [{ buildingInstanceId: 'coop', definitionId: 'kandang_ayam', animals: [{ status: 'IDLE' }] }];
    const kinds = () => waiting(state).map((w) => `${w.kind}:${w.building.instanceId}`);
    expect(kinds()).toEqual(expect.arrayContaining(['field:bldg_6', 'herd:coop']));
    expect(kinds().filter((k) => k.startsWith('workshop'))).toHaveLength(state.factories.length);
    coop.readyAt = state.lastSimAt + 60_000;
    expect(kinds()).not.toContain('herd:coop');
  });
});
