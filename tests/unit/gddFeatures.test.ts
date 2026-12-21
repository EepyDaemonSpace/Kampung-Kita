/** Features the 2026-12-21 review found missing (GDD v3 §4.3, §10.1; town building §3.4). */
import { describe, expect, it } from 'vitest';
import { sourceOf } from '@/data/balance/economy';
import { wear } from '@/domain/store/store';
import { validatePlacement } from '@/domain/world/placement';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import { createInitialGameState } from '@/domain/world/starterWorld';
import { FADE_SECONDS, musicStep, STEP_SECONDS } from '@/game/audio/gamelan';

describe('where an ingredient comes from', () => {
  it('names the field, the pen or the workshop', () => {
    expect(['padi', 'telur', 'beras', 'pakan_ayam'].map(sourceOf)).toEqual(['sawah', 'kandang_ayam', 'penggilingan', 'pabrik_pakan']);
  });
});

describe('a change of track', () => {
  const loudest = (notes: ReturnType<typeof musicStep>, voice: string) => Math.max(0, ...notes.filter((n) => n.voice === voice).map((n) => n.gain));

  it('fades the old one out while the new one comes in', () => {
    const settled = Math.ceil(FADE_SECONDS / STEP_SECONDS);
    // turning to night: the day's drum is still there at first, quieter each step, then gone
    const drum = [0, 2, 4].map((since) => loudest(musicStep('night', 8 * since, since), 'kendang'));
    expect(drum[0]).toBeGreaterThan(drum[1]);
    expect(drum[1]).toBeGreaterThan(drum[2]);
    expect(loudest(musicStep('night', 0, settled), 'kendang')).toBe(0);
    expect(loudest(musicStep('night', 0, 0), 'gong')).toBeGreaterThan(0);
    expect(musicStep('day', 5)).toEqual(musicStep('day', 5, settled));
  });
});

describe('town rank rewards', () => {
  const place = (id: string, population: number) =>
    validatePlacement(createInitialGameState(0).world, STARTER_BUILDINGS[id], 0, 0, 10_000, 20, population);

  it('opens a second lamp at Desa and festival banners at Kecamatan', () => {
    expect(place('deco_lantern', 59)).toMatchObject({ valid: false, error: 'RANK_TOO_LOW' });
    expect(place('deco_lantern', 60)).toMatchObject({ valid: true });
    expect(place('deco_penjor_merah', 149)).toMatchObject({ valid: false, error: 'RANK_TOO_LOW' });
    expect(place('deco_penjor_merah', 150)).toMatchObject({ valid: true });
  });

  it('lets a Kota Kecil paint its train without buying the colour', () => {
    const state = createInitialGameState(0);
    expect(wear({ ...state, population: 299 }, 'train', 'train_biru')).toMatchObject({ ok: false });
    expect(wear({ ...state, population: 300 }, 'train', 'train_biru')).toMatchObject({ ok: true, state: { worn: { train: 'train_biru' } } });
    expect(wear({ ...state, population: 300 }, 'house', 'house_bali')).toMatchObject({ ok: false });
  });
});
