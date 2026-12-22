/** Commands for the daily return: missions and express orders (GDD v4 §4.4, §4.5). */
import { ECONOMY } from '@/data/balance/economy';
import { addPoints } from '@/domain/league/league';
import { fillExpress } from '@/domain/daily/express';
import { streakBonus } from '@/domain/daily/streak';
import { claimChest, claimTask, claimWeekly, progressTask } from '@/domain/tugas/tugas';
import type { Command, CommandResult, GameController } from '../gameController';

export function onClaim(c: GameController, command: Command<'CLAIM_TASK' | 'CLAIM_CHEST' | 'CLAIM_WEEKLY'>): CommandResult {
  const res = command.type === 'CLAIM_TASK' ? claimTask(c.state, command.index) : command.type === 'CLAIM_CHEST' ? claimChest(c.state) : claimWeekly(c.state);
  if (!res.ok) return { ok: false, error: res.error };
  c.state = res.state;
  c.grantXp(res.xp);
  // a mission is the daily task itself; the chests are rewards for finishing them (GDD v4 §6.7)
  if (command.type === 'CLAIM_TASK') c.state = addPoints(c.state, ECONOMY.league.missionPoints);
  c.notifyState();
  return { ok: true };
}

export function onFillExpress(c: GameController, command: Command<'FILL_EXPRESS'>): CommandResult {
  const res = fillExpress(c.state, command.orderId);
  if (!res.ok || !res.order) return { ok: false, error: res.error };
  // the streak adds its share on top
  c.state = { ...res.state, currency: res.state.currency + Math.round(res.order.rewardCurrency * streakBonus(c.state)), ordersSent: res.state.ordersSent + 1 };
  c.grantXp(res.order.rewardXp);
  c.state = addPoints(c.state, res.order.rewardCurrency / ECONOMY.league.orderKoinPerPoint);
  c.state = progressTask(progressTask(c.state, 'express', 1), 'orders', 1);
  c.events.emit({ type: 'ORDER_COMPLETED', orderId: command.orderId });
  c.notifyState();
  return { ok: true };
}
