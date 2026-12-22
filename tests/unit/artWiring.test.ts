import { describe, expect, it } from 'vitest';
import { ITEM_ICONS, PORTRAITS } from '@/data/assets/itemIcons';
import { SPRITE_MANIFEST } from '@/data/assets/spriteManifest';
import { ECONOMY } from '@/data/balance/economy';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import { STARTER_ITEMS } from '@/data/items/starterItems';
import { STARTER_RECIPES } from '@/data/recipes/starterRecipes';
import { RESIDENTS, residentId } from '@/domain/orders/orders';

describe('art wiring', () => {
  it('gives every good and material its own picture', () => {
    const ids = [...new Set([...Object.keys(STARTER_ITEMS), ...ECONOMY.barn.materials, ...ECONOMY.expansion.materials])];
    for (const id of ids) expect(ITEM_ICONS[id], id).toBeTruthy();
    // two pairs share on purpose: both animal feeds, both cassava crisps
    const own = ids.filter((id) => id !== 'pakan_sapi' && id !== 'keripik_pedas');
    expect(new Set(own.map((id) => ITEM_ICONS[id])).size).toBe(own.length);
  });

  it('shows a picture for every recipe a workshop can run, as a job in its queue', () => {
    for (const id of Object.keys(STARTER_RECIPES)) expect(ITEM_ICONS[id], id).toBeTruthy();
  });

  it('has a face for every neighbour', () => {
    for (const resident of RESIDENTS) expect(PORTRAITS[residentId(resident)], resident).toBeTruthy();
  });

  it('draws a ripe field of its own for every crop, so no crop ripens looking like rice', () => {
    const urls = Object.keys(ECONOMY.crops).map((id) => SPRITE_MANIFEST[`crop_ready_${id}`]?.url);
    for (const [i, id] of Object.keys(ECONOMY.crops).entries()) expect(urls[i], id).toBeTruthy();
    expect(new Set(urls).size).toBe(urls.length);
  });

  it('draws every building with art of its own', () => {
    const keys = Object.values(STARTER_BUILDINGS).map((b) => b.assetKey);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) expect(SPRITE_MANIFEST[key], key).toBeDefined();
  });
});
