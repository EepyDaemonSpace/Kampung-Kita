import { describe, expect, it } from 'vitest';
import { ITEM_ICONS, PORTRAITS } from '@/data/assets/itemIcons';
import { SPRITE_MANIFEST } from '@/data/assets/spriteManifest';
import { ECONOMY } from '@/data/balance/economy';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import { STARTER_ITEMS } from '@/data/items/starterItems';
import { RESIDENTS, residentId } from '@/domain/orders/orders';

describe('art wiring', () => {
  it('gives every good and material its own picture', () => {
    const ids = [...new Set([...Object.keys(STARTER_ITEMS), ...ECONOMY.barn.materials, ...ECONOMY.expansion.materials])];
    for (const id of ids) expect(ITEM_ICONS[id], id).toBeTruthy();
    // two pairs share on purpose: both animal feeds, both cassava crisps
    const own = ids.filter((id) => id !== 'pakan_sapi' && id !== 'keripik_pedas');
    expect(new Set(own.map((id) => ITEM_ICONS[id])).size).toBe(own.length);
  });

  it('has a face for every neighbour', () => {
    for (const resident of RESIDENTS) expect(PORTRAITS[residentId(resident)], resident).toBeTruthy();
  });

  it('draws every building with art of its own', () => {
    const keys = Object.values(STARTER_BUILDINGS).map((b) => b.assetKey);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) expect(SPRITE_MANIFEST[key], key).toBeDefined();
  });
});
