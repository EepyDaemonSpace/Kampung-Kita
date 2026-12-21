/** Village projects, given in parts, that each change a rule for good (GDD §13.4). Pure. */
import { ECONOMY } from '@/data/balance/economy';
import { getItemCount, removeItems } from '@/domain/inventory/inventory';
import type { GameState } from '@/domain/world/starterWorld';

export type ProjectId = keyof typeof ECONOMY.projects;
export type ContributionKind = 'koin' | 'goods' | 'materials';

export interface ProjectProgress {
  koin: number;
  goods: Record<string, number>;
  materials: Record<string, number>;
  done: boolean;
}

export type ProjectError = 'PROJECT_NOT_FOUND' | 'LOCKED' | 'OVERPAY' | 'INSUFFICIENT_CURRENCY' | 'INSUFFICIENT_INPUTS';

export const hasProject = (state: GameState, id: ProjectId): boolean => Boolean(state.projects[id]?.done);

export const progressOf = (state: GameState, id: ProjectId): ProjectProgress =>
  state.projects[id] ?? { koin: 0, goods: {}, materials: {}, done: false };

/** How much of one part a project still needs. */
export function remaining(state: GameState, id: ProjectId, kind: ContributionKind, itemId = ''): number {
  const project = ECONOMY.projects[id];
  const given = progressOf(state, id);
  if (kind === 'koin') return project.koin - given.koin;
  return ((project[kind] as Record<string, number>)[itemId] ?? 0) - (given[kind][itemId] ?? 0);
}

/** How much of one part the player has to give. */
export const onHand = (state: GameState, kind: ContributionKind, itemId = ''): number =>
  kind === 'koin' ? state.currency : kind === 'goods' ? getItemCount(state.inventory, itemId) : (state.materials[itemId] ?? 0);

export function contribute(
  state: GameState,
  id: ProjectId,
  kind: ContributionKind,
  quantity: number,
  itemId = '',
): { ok: boolean; state: GameState; error?: ProjectError; finished?: boolean } {
  const project = ECONOMY.projects[id];
  if (!project) return { ok: false, state, error: 'PROJECT_NOT_FOUND' };
  if (state.level < project.level) return { ok: false, state, error: 'LOCKED' };
  if (!Number.isInteger(quantity) || quantity <= 0 || quantity > remaining(state, id, kind, itemId)) {
    return { ok: false, state, error: 'OVERPAY' };
  }
  if (onHand(state, kind, itemId) < quantity) {
    return { ok: false, state, error: kind === 'koin' ? 'INSUFFICIENT_CURRENCY' : 'INSUFFICIENT_INPUTS' };
  }

  const given = progressOf(state, id);
  const part: ProjectProgress =
    kind === 'koin' ? { ...given, koin: given.koin + quantity } : { ...given, [kind]: { ...given[kind], [itemId]: (given[kind][itemId] ?? 0) + quantity } };
  let next: GameState = { ...state, projects: { ...state.projects, [id]: part } };
  if (kind === 'koin') next.currency -= quantity;
  else if (kind === 'goods') next.inventory = removeItems(next.inventory, itemId, quantity).inventory;
  else next.materials = { ...next.materials, [itemId]: next.materials[itemId] - quantity };

  const done =
    part.koin >= project.koin &&
    Object.keys(project.goods).every((g) => remaining(next, id, 'goods', g) === 0) &&
    Object.keys(project.materials).every((m) => remaining(next, id, 'materials', m) === 0);
  if (done) next = { ...next, projects: { ...next.projects, [id]: { ...part, done: true } } };
  return { ok: true, state: next, finished: done };
}

/** A landmark waits for the project it celebrates. */
export const landmarkLocked = (state: Parameters<typeof hasProject>[0], definitionId: string): boolean =>
  definitionId.startsWith('landmark_') && !hasProject(state, definitionId.slice('landmark_'.length) as ProjectId);

