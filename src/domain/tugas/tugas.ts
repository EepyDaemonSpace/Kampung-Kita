/** Daily and weekly missions (GDD v4 §4.5), and jamu, which finishes a timer. Pure. */
import { patchAt, patchKey } from '@/domain/forest/logging';
import { addJamu } from '@/domain/daily/rewardBox';
import { getItemCount } from '@/domain/inventory/inventory';
import { STARTER_LIVESTOCK } from '@/domain/livestock/livestock';
import { isBuilt } from '@/domain/town/construction';
import { streakFullDay } from '@/domain/daily/streak';
import { weekOf } from '@/domain/pacu/pacu';
import { ECONOMY } from '@/data/balance/economy';
import { xpToReach } from '@/data/balance/progression';
import { makeableGoods, random } from '@/domain/orders/orders';
import { dayKey } from '@/domain/pasar/pasar';
import type { GameState } from '@/domain/world/starterWorld';

const T = ECONOMY.tugas;

export type TaskKind = 'harvest' | 'orders' | 'goods' | 'animals' | 'wagons' | 'express';

export interface DailyTask {
  kind: TaskKind;
  goal: number;
  progress: number;
  claimed: boolean;
}

export interface TaskState {
  day: number;
  list: DailyTask[];
  chest: boolean;
  /** The day's one free swap has been used. */
  swapped: boolean;
}

export interface WeeklyState {
  week: number;
  list: DailyTask[];
  chest: boolean;
}

export type JamuTarget =
  | { kind: 'field' | 'workshop' | 'herd'; buildingInstanceId: string }
  | { kind: 'train' }
  | { kind: 'truck' }
  | { kind: 'boat' }
  | { kind: 'logging'; x: number; y: number }
  | { kind: 'building'; buildingInstanceId: string };

/** The kinds of mission this town can do right now. */
export function doableKinds(state: GameState): TaskKind[] {
  const goods = makeableGoods(state);
  const warung = state.world.buildings.some((b) => b.definitionId === 'warung' && isBuilt(b, state.lastSimAt));
  const doable: Record<TaskKind, boolean> = {
    harvest: state.cropPlots.length > 0,
    orders: goods.length > 0 && warung,
    goods: state.factories.length > 0,
    // a herd needs feed: in store, already eaten, or something the town can make
    animals: state.livestock.some((herd) => {
      const def = STARTER_LIVESTOCK[herd.definitionId];
      return goods.includes(def.productItemId) || getItemCount(state.inventory, def.feedItemId) > 0 || herd.animals.some((a) => a.status !== 'IDLE');
    }),
    wagons: state.train !== null,
    express: state.level >= ECONOMY.express.level && goods.length > 0,
  };
  return (Object.keys(doable) as TaskKind[]).filter((kind) => doable[kind]);
}

/** Draws `count` different kinds, each sized by its place in `sizes`. */
function draw(pool: TaskKind[], count: number, sizes: readonly number[], seed: number): DailyTask[] {
  const rest = [...pool];
  const next = random(seed);
  const list: DailyTask[] = [];
  while (list.length < count && rest.length > 0) {
    const [kind] = rest.splice(Math.floor(next() * rest.length), 1);
    list.push({ kind, goal: Math.max(1, Math.round(T.goals[kind] * sizes[list.length % sizes.length])), progress: 0, claimed: false });
  }
  return list;
}

/** A new day brings three missions, a new week five. */
export function refreshTasks(state: GameState): GameState {
  let next = state;
  const day = dayKey(state.lastSimAt);
  if (state.level >= ECONOMY.features.tugas_harian.level && state.tasks.day < day) {
    const list = draw(doableKinds(state), T.perDay, T.tierSizes, state.orderSeed + day * 31);
    next = { ...next, tasks: { day, list, chest: false, swapped: false } };
  }
  const week = weekOf(state.lastSimAt);
  if (state.level >= T.weeklyLevel && state.weekly.week < week) {
    const list = draw(doableKinds(state), T.weeklyCount, [T.weeklySize], state.orderSeed + week * 53);
    next = { ...next, weekly: { week, list, chest: false } };
  }
  return next;
}

/** Counts an action towards the day's and the week's missions. */
export function progressTask(state: GameState, kind: TaskKind, amount: number): GameState {
  if (amount <= 0) return state;
  const count = (list: DailyTask[]) => list.map((task) => (task.kind === kind ? { ...task, progress: Math.min(task.goal, task.progress + amount) } : task));
  return { ...state, tasks: { ...state.tasks, list: count(state.tasks.list) }, weekly: { ...state.weekly, list: count(state.weekly.list) } };
}

export interface Reward {
  koin: number;
  xp: number;
  jamu: number;
  kepeng: number;
  material?: string;
}

/** The XP from this level to the next, at any level (the road has no end). */
const levelSpan = (level: number): number => xpToReach(level + 1) - xpToReach(level);

/** What a day's mission pays, by its place: easy, medium, hard. */
export function taskReward(tier: number, level: number, seed: number): Reward {
  const r = T.rewards[Math.min(tier, T.rewards.length - 1)];
  const materials = [...ECONOMY.barn.materials, ...ECONOMY.expansion.materials];
  return {
    koin: r.koinPerLevel * level,
    // a share of what this level takes, so a day's missions can never skip one
    xp: Math.max(1, Math.round(r.xpShare * levelSpan(level))),
    jamu: r.jamu,
    kepeng: 0,
    material: r.material ? materials[Math.floor(random(seed)() * materials.length)] : undefined,
  };
}

export const chestReady = (tasks: TaskState): boolean => !tasks.chest && tasks.list.length > 0 && tasks.list.every((t) => t.progress >= t.goal);
export const weeklyReady = (weekly: WeeklyState): boolean => !weekly.chest && weekly.list.filter((t) => t.progress >= t.goal).length >= T.weeklyNeeded;

const pay = (state: GameState, reward: Reward): GameState =>
  addJamu(
    {
      ...state,
      currency: state.currency + reward.koin,
      kepeng: state.kepeng + reward.kepeng,
      materials: reward.material ? { ...state.materials, [reward.material]: (state.materials[reward.material] ?? 0) + 1 } : state.materials,
    },
    reward.jamu,
  );

export type TaskError = 'NOT_READY' | 'ALREADY_DONE';
type Claim = { ok: boolean; state: GameState; xp: number; error?: TaskError };
const refuse = (state: GameState, error: TaskError): Claim => ({ ok: false, state, xp: 0, error });

export function claimTask(state: GameState, index: number): Claim {
  const task = state.tasks.list[index];
  if (!task || task.claimed || task.progress < task.goal) return refuse(state, 'NOT_READY');
  const reward = taskReward(index, state.level, state.orderSeed + state.tasks.day + index);
  const list = state.tasks.list.map((t, i) => (i === index ? { ...t, claimed: true } : t));
  return { ok: true, xp: reward.xp, state: pay({ ...state, tasks: { ...state.tasks, list } }, reward) };
}

export function claimChest(state: GameState): Claim {
  if (!chestReady(state.tasks)) return refuse(state, 'NOT_READY');
  const reward = { koin: T.chest.koinPerLevel * state.level, xp: 0, jamu: 0, kepeng: T.chest.kepeng };
  return { ok: true, xp: 0, state: streakFullDay(pay({ ...state, tasks: { ...state.tasks, chest: true } }, reward)) };
}

export function claimWeekly(state: GameState): Claim {
  if (!weeklyReady(state.weekly)) return refuse(state, 'NOT_READY');
  const reward = { koin: T.weeklyChest.koinPerLevel * state.level, xp: 0, jamu: T.weeklyChest.jamu, kepeng: T.weeklyChest.kepeng };
  return { ok: true, xp: 0, state: pay({ ...state, weekly: { ...state.weekly, chest: true } }, reward) };
}

/** Once a day, trades a mission for a kind not already on the list. */
export function swapTask(state: GameState, index: number): { ok: boolean; state: GameState; error?: TaskError } {
  const task = state.tasks.list[index];
  if (!task || task.claimed) return { ok: false, state, error: 'NOT_READY' };
  if (state.tasks.swapped) return { ok: false, state, error: 'ALREADY_DONE' };
  const spare = doableKinds(state).filter((kind) => !state.tasks.list.some((t) => t.kind === kind));
  if (!spare.length) return { ok: false, state, error: 'NOT_READY' };
  const kind = spare[Math.floor(random(state.orderSeed + state.tasks.day * 7 + index)() * spare.length)];
  const fresh: DailyTask = { kind, goal: Math.max(1, Math.round(T.goals[kind] * T.tierSizes[index])), progress: 0, claimed: false };
  const list = state.tasks.list.map((t, i) => (i === index ? fresh : t));
  return { ok: true, state: { ...state, tasks: { ...state.tasks, list, swapped: true } } };
}

/** Finishes one running timer now, or returns null when that target has none. */
export function finishTimer(state: GameState, target: JamuTarget): GameState | null {
  const now = state.lastSimAt;

  if (target.kind === 'train' || target.kind === 'truck') {
    const convoy = state[target.kind];
    if (!convoy || convoy.returnsAt === null || convoy.returnsAt <= now) return null;
    return { ...state, [target.kind]: { ...convoy, returnsAt: now } };
  }

  if (target.kind === 'boat') {
    const { voyage } = state;
    if (!voyage || voyage.returnsAt <= now) return null;
    return { ...state, voyage: { ...voyage, returnsAt: now } };
  }

  if (target.kind === 'building') {
    const site = state.world.buildings.find((b) => b.instanceId === target.buildingInstanceId && b.readyAt > now);
    if (!site) return null;
    return { ...state, world: { ...state.world, buildings: state.world.buildings.map((b) => (b === site ? { ...b, readyAt: now } : b)) } };
  }

  if (target.kind === 'logging') {
    const { px, py } = patchAt(target.x, target.y);
    const job = state.logging.find((j) => j.patch === patchKey(px, py) && j.readyAt > now);
    if (!job) return null;
    return { ...state, logging: state.logging.map((j) => (j === job ? { ...j, readyAt: now } : j)) };
  }

  const id = target.buildingInstanceId;
  if (target.kind === 'field') {
    const plot = state.cropPlots.find((p) => p.buildingInstanceId === id);
    if (plot?.status !== 'GROWING') return null;
    const cropPlots = state.cropPlots.map((p) =>
      p === plot ? { ...p, status: 'READY' as const, readyAt: now } : p,
    );
    return { ...state, cropPlots };
  }

  if (target.kind === 'herd') {
    const herd = state.livestock.find((l) => l.buildingInstanceId === id);
    if (!herd?.animals.some((a) => a.status === 'PRODUCING')) return null;
    const animals = herd.animals.map((a) =>
      a.status === 'PRODUCING' ? { ...a, status: 'READY' as const, readyAt: now } : a,
    );
    return { ...state, livestock: state.livestock.map((l) => (l === herd ? { ...herd, animals } : l)) };
  }

  const factory = state.factories.find((f) => f.buildingInstanceId === id);
  const index = factory?.jobs.findIndex((j) => j.readyAt > now) ?? -1;
  if (!factory || index < 0) return null;
  // Finishing the running job pulls everything queued behind it forward.
  const saved = factory.jobs[index].readyAt - now;
  const jobs = factory.jobs.map((job, i) => {
    if (i < index) return job;
    if (i === index) return { ...job, readyAt: now };
    return { ...job, startedAt: job.startedAt - saved, readyAt: job.readyAt - saved };
  });
  return { ...state, factories: state.factories.map((f) => (f === factory ? { ...factory, jobs } : f)) };
}

/** Finishes every running timer (crops, herds, workshops, buildings, logging, transport). Used by the dev build. */
export function finishAllTimers(state: GameState): GameState {
  const targets: JamuTarget[] = [
    { kind: 'train' },
    { kind: 'truck' },
    { kind: 'boat' },
    ...state.world.buildings.map((b) => ({ kind: 'building' as const, buildingInstanceId: b.instanceId })),
    ...state.cropPlots.map((p) => ({ kind: 'field' as const, buildingInstanceId: p.buildingInstanceId })),
    ...state.livestock.map((l) => ({ kind: 'herd' as const, buildingInstanceId: l.buildingInstanceId })),
    // one finish per queued job: each call completes the next one
    ...state.factories.flatMap((f) => f.jobs.map(() => ({ kind: 'workshop' as const, buildingInstanceId: f.buildingInstanceId }))),
  ];
  const done = targets.reduce((next, target) => finishTimer(next, target) ?? next, state);
  // logging has no jamu target by patch, and the two order waits are not rushable at all
  const now = done.lastSimAt;
  const logging = done.logging.some((j) => j.readyAt > now) ? done.logging.map((j) => ({ ...j, readyAt: Math.min(j.readyAt, now) })) : done.logging;
  const orders = done.orders.some((o) => o.availableAt > now) ? done.orders.map((o) => ({ ...o, availableAt: Math.min(o.availableAt, now) })) : done.orders;
  const express = done.express.nextAt > now ? { ...done.express, nextAt: now } : done.express;
  if (logging === done.logging && orders === done.orders && express === done.express) return done;
  return { ...done, logging, orders, express };
}
