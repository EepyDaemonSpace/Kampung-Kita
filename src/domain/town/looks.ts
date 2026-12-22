/** How the houses look in each era (GDD v4 §4.3). Pure. */
import { hasProject } from '@/domain/projects/projects';
import type { GameState } from '@/domain/world/starterWorld';

/** The picture a house of this level wears once the Gapura Desa stands: the Desa look. Undefined: the usual one. */
export const houseLook = (state: GameState, level: number): string | undefined =>
  hasProject(state, 'gapura') && level >= 1 && level <= 3 ? `bldg_house_desa_${level}` : undefined;
