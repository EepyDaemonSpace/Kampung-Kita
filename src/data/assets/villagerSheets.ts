import metrics from '@/assets/gen/walkers/walkers.json';

const urls = import.meta.glob<string>('@/assets/gen/walkers/walk_*.webp', { eager: true, import: 'default' });

export interface VillagerSheet {
  key: string;
  url: string;
  frameWidth: number;
  frameHeight: number;
  /** On-screen size of one frame. */
  width: number;
  height: number;
}

/** One walk sheet per villager look; cut by tools/asset-pipeline/build_assets.py. */
export const VILLAGER_SHEETS: VillagerSheet[] = Object.entries(metrics).map(([key, size]) => ({
  key,
  url: Object.entries(urls).find(([path]) => path.endsWith(`/${key}.webp`))![1],
  ...size,
}));
