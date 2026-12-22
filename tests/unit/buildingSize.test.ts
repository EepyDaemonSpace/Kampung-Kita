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

describe('every building stands exactly on its plot', () => {
  // tools/asset-pipeline/base_audit.py --fix measures each picture's ground base and sets its display size and anchor
  // so the base is a 2x2 plot wide (128 px; the scene scales it up for bigger plots) and centred on the anchor
  it('has a base 128 px wide, centred on its anchor, for every building picture', async () => {
    const { default: metrics } = await import('@/assets/gen/metrics.json');
    const { default: bases } = await import('@/assets/gen/bases.json');
    const sizes = metrics as Record<string, { width: number; height: number; originX?: number; originY: number }>;
    const measured = bases as Record<string, { texW: number; baseTex: number; cx: number; cy: number }>;
    const skipped = ['bldg_scaffold', 'bldg_warung_lvl1', 'bldg_house_toraja', 'bldg_house_minang', 'bldg_pendopo'];
    const buildings = Object.keys(sizes).filter((id) => id.startsWith('bldg_') && !skipped.includes(id));
    expect(buildings.length).toBeGreaterThan(30);
    for (const id of buildings) {
      const m = measured[id];
      expect(m, `${id} has not been measured: run base_audit.py --fix`).toBeDefined();
      const px = sizes[id].width / m.texW; // display px per texture px
      expect(Math.abs(m.baseTex * px - 128), `${id} base width`).toBeLessThanOrEqual(2);
      expect(Math.abs(m.cx - (sizes[id].originX ?? 0.5) * m.texW) * px, `${id} anchor across`).toBeLessThanOrEqual(1.5);
      expect(Math.abs(m.cy - sizes[id].originY * (m.texW * (sizes[id].height / sizes[id].width))) * px, `${id} anchor down`).toBeLessThanOrEqual(1.5);
    }
  });
});
