import { describe, expect, it } from 'vitest';
import { unlockCards } from '@/domain/progression/unlocks';
import { STRINGS } from '@/data/localization/strings';
import { ECONOMY } from '@/data/balance/economy';

describe('unlock cards', () => {
  it('gathers every unread system, once, in the order they open', () => {
    expect(unlockCards(2, [], true)).toEqual([]);
    expect(unlockCards(6, [], true)).toEqual(['compost', 'arrange', 'soil', 'seasons']);
    expect(unlockCards(6, ['compost', 'arrange', 'soil', 'seasons'], true)).toEqual([]);
  });

  it('says nothing about compost before there is an animal to make it', () => {
    expect(unlockCards(4, [], false)).toEqual(['arrange', 'soil']);
  });

  it('has its card written in both languages', () => {
    for (const id of Object.keys(ECONOMY.introducedAtLevel)) {
      for (const key of [`unlock.${id}`, `unlock.name.${id}`]) {
        expect(STRINGS.id[key]).toBeTruthy();
        expect(STRINGS.en[key]).toBeTruthy();
      }
    }
  });
});
