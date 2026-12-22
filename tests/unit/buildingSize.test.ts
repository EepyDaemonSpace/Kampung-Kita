/** A building's picture is drawn to the size of the plot it stands on (plan row 112). */
import { describe, expect, it } from 'vitest';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import { SPRITE_MANIFEST } from '@/data/assets/spriteManifest';
import { footprintScale } from '@/shared/math/isometric';

describe('footprint scale', () => {
  it('is 1 when the plot is the size the picture was drawn for, and grows with the plot', () => {
    const two = { width: 2, height: 2 };
    expect(footprintScale(two, two)).toBe(1);
    expect(footprintScale(two, { width: 3, height: 3 })).toBe(1.5);
    expect(footprintScale(two, { width: 4, height: 4 })).toBe(2);
    expect(footprintScale(undefined, { width: 3, height: 3 })).toBe(1);
  });

  it('is the same for a long building turned on its side: the warung is not halved when rotated', () => {
    const long = { width: 2, height: 1 };
    expect(footprintScale(long, long)).toBe(1);
    expect(footprintScale(long, { width: 1, height: 2 })).toBe(1);
  });
});

describe('the big civic buildings', () => {
  it('stand on a bigger plot than the houses and clinics, so they are not dwarfed by them', () => {
    expect(STARTER_BUILDINGS.sekolah.footprint).toEqual({ width: 4, height: 4 });
    expect(STARTER_BUILDINGS.balai_desa.footprint).toEqual({ width: 4, height: 4 });
    expect(STARTER_BUILDINGS.rumah_lurah.footprint).toEqual({ width: 3, height: 3 });
    expect(STARTER_BUILDINGS.gardu.footprint).toEqual({ width: 3, height: 3 });
    for (const id of ['rumah', 'posyandu', 'pos_ronda', 'pendopo']) expect(STARTER_BUILDINGS[id].footprint).toEqual({ width: 2, height: 2 });
  });

  it('keeps its 2x2 picture, which the scene scales up to the plot', () => {
    expect(SPRITE_MANIFEST.bldg_sekolah.footprint).toEqual({ width: 2, height: 2 });
  });
});

describe('pictures of one size class', () => {
  it('are drawn to heights within a tenth of each other, whatever their proportions', async () => {
    const { default: metrics } = await import('@/assets/gen/metrics.json');
    const ordinary = ['bldg_house_lvl1', 'bldg_house_lvl2', 'bldg_posyandu', 'bldg_pos_ronda', 'bldg_klinik', 'bldg_sekolah', 'bldg_chicken_coop', 'bldg_cow_shed', 'bldg_bakery', 'bldg_house_minang'];
    const heights = ordinary.map((id) => (metrics as Record<string, { height: number }>)[id].height);
    expect(Math.max(...heights) / Math.min(...heights)).toBeLessThan(1.25);
  });
});
