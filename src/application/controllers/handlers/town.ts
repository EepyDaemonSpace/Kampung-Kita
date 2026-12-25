/** Commands for the town: shop, neighbours, projects and celebrations. */
import { acceptContract, deliver } from '@/domain/contracts/contracts';
import { contribute, type ProjectId } from '@/domain/projects/projects';
import { setHelper } from '@/domain/trust/trust';
import { chooseSpeciality } from '@/domain/production/mastery';
import { buyCrew, buyItem, buyJamu, wear, topUp } from '@/domain/store/store';
import { celebrate } from '@/domain/events/events';
import { paddle } from '@/domain/pacu/pacu';
import type { Command, CommandResult, GameController } from '../gameController';

export function onCelebrate(c: GameController, command: Command<'CELEBRATE'>): CommandResult {
  return c.settle(celebrate(c.state, command.step));
}

export function onPaddle(c: GameController, command: Command<'PADDLE'>): CommandResult {
  return c.settle(paddle(c.state, command.itemId, command.quantity));
}

export function onBuyItem(c: GameController, command: Command<'BUY_ITEM'>): CommandResult {
  return c.settle(buyItem(c.state, command.id));
}

export function onWear(c: GameController, command: Command<'WEAR'>): CommandResult {
  return c.settle(wear(c.state, command.kind, command.id));
}

export function onBuyJamu(c: GameController, _command: Command<'BUY_JAMU'>): CommandResult {
  return c.settle(buyJamu(c.state));
}

export function onBuyCrew(c: GameController, _command: Command<'BUY_CREW'>): CommandResult {
  return c.settle(buyCrew(c.state));
}

export function onTopUp(c: GameController, command: Command<'TOP_UP'>): CommandResult {
  // nothing is paid for, so only the dev server (instant timers) grants it
  if (!c.instant) return { ok: false, error: 'TOP_UP_CLOSED' };
  const bought = topUp(c.state, command.pack);
  if (bought.ok) c.purse = bought.state.kepeng; // bought, not earned: a guest keeps it
  return c.settle(bought);
}

export function onChooseSpeciality(c: GameController, command: Command<'CHOOSE_SPECIALITY'>): CommandResult {
  return c.settle(chooseSpeciality(c.state, command.workshopType, command.speciality));
}

export function onSetHelper(c: GameController, command: Command<'SET_HELPER'>): CommandResult {
  return c.settle(setHelper(c.state, command.buildingInstanceId));
}

export function onAcceptContract(c: GameController, command: Command<'ACCEPT_CONTRACT'>): CommandResult {
  return c.settle(acceptContract(c.state, command.id));
}

export function onDeliverContract(c: GameController, command: Command<'DELIVER_CONTRACT'>): CommandResult {
  return c.settle(deliver(c.state, command.id, command.quantity));
}

export function onContribute(c: GameController, command: Command<'CONTRIBUTE'>): CommandResult {
  return c.settle(contribute(c.state, command.projectId as ProjectId, command.kind, command.quantity, command.itemId));
}
