import { describe, expect, it } from 'vitest';
import { GOOD_IDS, LEVEL_XP, priceOf, unlocksAt, xpOf } from '@/data/balance/economy';
import { STARTER_CROPS } from '@/data/crops/starterCrops';
import { STARTER_RECIPES } from '@/data/recipes/starterRecipes';

describe('economy data (GDD v3 §6, §7)', () => {
  it('derives the prices and XP published in design/balance/tables.md', () => {
    expect(priceOf('padi')).toBe(3);
    expect(priceOf('beras')).toBe(19);
    expect(priceOf('telur')).toBe(30);
    expect(priceOf('tumpeng')).toBe(545);
    expect(xpOf('padi')).toBe(1);
    expect(xpOf('beras')).toBe(4);
    expect(LEVEL_XP).toHaveLength(50);
    expect(LEVEL_XP[19]).toBe(14660);
  });

  it('unlocks something at every level and never asks for an unknown ingredient', () => {
    for (let level = 1; level <= 50; level++) expect(unlocksAt(level).length).toBeGreaterThan(0);
    for (const recipe of Object.values(STARTER_RECIPES)) {
      for (const input of recipe.inputs) expect(GOOD_IDS).toContain(input.itemId);
    }
    for (const crop of Object.values(STARTER_CROPS)) expect(GOOD_IDS).toContain(crop.harvestItemId);
  });
});
