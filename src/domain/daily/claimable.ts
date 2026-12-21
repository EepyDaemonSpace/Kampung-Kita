/** How many rewards are waiting to be taken: the number on the Misi button. Pure. */
import { claimableDistricts } from '@/domain/world/districts';
import { loginDue } from '@/domain/daily/login';
import { chestReady, weeklyReady } from '@/domain/tugas/tugas';
import type { GameState } from '@/domain/world/starterWorld';

export const claimable = (state: GameState): number =>
  (loginDue(state) ? 1 : 0) +
  state.tasks.list.filter((t) => !t.claimed && t.progress >= t.goal).length +
  (chestReady(state.tasks) ? 1 : 0) +
  (weeklyReady(state.weekly) ? 1 : 0) +
  claimableDistricts(state);
