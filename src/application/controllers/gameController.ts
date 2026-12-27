import type { LayoutStep } from '@/application/layoutDraft';
import { placeStored, storeBuilding } from '@/domain/world/store';
import { sellBuilding } from '@/domain/world/sell';
import { ECONOMY, levelUpMaterials, unlocksAt } from '@/data/balance/economy';
import { computeLevelFromXp } from '@/data/balance/progression';
import { expireContracts } from '@/domain/contracts/contracts';
import { type ContributionKind } from '@/domain/projects/projects';
import { type Speciality } from '@/domain/production/mastery';
import { type Wearable } from '@/domain/store/store';
import { houseBonus } from '@/domain/town/bonuses';
import { isBuilt } from '@/domain/town/construction';
import { refillOrders } from '@/domain/orders/orders';
import { advanceSimulation } from '@/domain/simulation/coordinator';
import { populationCap } from '@/domain/town/town';
import { refreshRace } from '@/domain/pacu/pacu';
import { type IslandId } from '@/domain/pinisi/pinisi';
import { refreshTrain } from '@/domain/kereta/kereta';
import { finishAllTimers, refreshTasks, type JamuTarget } from '@/domain/tugas/tugas';
import { refreshMarket } from '@/domain/pasar/pasar';
import type { GameState } from '@/domain/world/starterWorld';
import type { PlacedBuilding } from '@/domain/world/types';
import { EventBus } from '@/application/events/eventBus';
import { readyThings, restartable } from '@/domain/town/ready';
import { claimLogin } from '@/domain/daily/login';
import { refreshExpress } from '@/domain/daily/express';
import { settleRewardBox } from '@/domain/daily/rewardBox';
import { settleMoveIn } from '@/domain/town/moveIn';
import { swapTask } from '@/domain/tugas/tugas';
import { collectTax, feedTown } from '@/domain/town/happiness';
import { toggleRunning } from '@/domain/town/workers';
import { upgradeBuilding } from '@/domain/production/upgrade';
import { acceptHajatan, deliverCourse, refreshHajatan } from '@/domain/hajatan/hajatan';
import { addPoints, refreshLeague, taxPoints } from '@/domain/league/league';
import { growPlots } from '@/domain/world/plots';
import { claimDistrict, type DistrictId } from '@/domain/world/districts';
import { buyBoost, buyBuilder, buyKepengSlot, buyStorage, xpFactor, type BoosterId } from '@/domain/store/boosters';
import { baseId } from '@/domain/inventory/inventory';
import * as daily from './handlers/daily';
import * as world from './handlers/world';
import * as farm from './handlers/farm';
import * as workshop from './handlers/workshop';
import * as trade from './handlers/trade';
import * as town from './handlers/town';

export type GameCommand =
  | {
      type: 'PLACE_BUILDING';
      definitionId: string;
      originX: number;
      originY: number;
      timestampMs: number;
    }
  | {
      type: 'ROTATE_BUILDING';
      buildingInstanceId: string;
    }
  | {
      type: 'MOVE_BUILDING';
      buildingInstanceId: string;
      originX: number;
      originY: number;
    }
  | {
      type: 'REMOVE_BUILDING';
      buildingInstanceId: string;
    }
  | { type: 'REPLACE_BUILDING'; buildingInstanceId: string; definitionId: string; keep: boolean; timestampMs: number }
  | { type: 'MOVE_GROUP'; buildingInstanceIds: string[]; dx: number; dy: number }
  | { type: 'STORE_BUILDING'; buildingInstanceId: string }
  | { type: 'PLACE_STORED'; buildingInstanceId: string; originX: number; originY: number }
  | { type: 'SELL_BUILDING'; buildingInstanceId: string }
  | { type: 'COMMIT_LAYOUT'; steps: LayoutStep[] }
  | {
      type: 'UPGRADE_HOUSE';
      buildingInstanceId: string;
      timestampMs: number;
    }
  | {
      type: 'START_LOGGING';
      x: number;
      y: number;
      timestampMs: number;
    }
  | {
      type: 'HAUL_LOGS';
      x: number;
      y: number;
      timestampMs: number;
    }
  | { type: 'START_GATHERING'; timestampMs: number }
  | { type: 'HAUL_GATHERING'; timestampMs: number }
  | {
      type: 'SHARPEN_AXE';
    }
  | { type: 'BUY_TOOL'; toolId: string }
  | {
      type: 'UNDO_REMOVE';
    }
  | { type: 'REMOVE_ROAD'; x: number; y: number }
  | { type: 'CLEAR_SOIL'; cells: Array<{ x: number; y: number }> }
  | { type: 'SELL_MATERIAL'; materialId: string; quantity: number }
  | {
      type: 'PLANT_CROP';
      buildingInstanceId: string;
      cropId: string;
      timestampMs: number;
      compost?: boolean;
    }
  | {
      type: 'HARVEST_CROP';
      buildingInstanceId: string;
    }
  | {
      type: 'PLANT_MANY';
      buildingInstanceIds: string[];
      cropId: string;
      timestampMs: number;
      compost?: boolean;
    }
  | {
      type: 'HARVEST_MANY';
      buildingInstanceIds: string[];
    }
  | {
      type: 'SELL_ITEM';
      itemId: string;
      quantity: number;
    }
  | {
      type: 'FEED_ANIMAL';
      buildingInstanceId: string;
      timestampMs: number;
    }
  | {
      type: 'COLLECT_ANIMAL_PRODUCT';
      buildingInstanceId: string;
    }
  | {
      type: 'START_PRODUCTION';
      buildingInstanceId: string;
      recipeId: string;
      timestampMs: number;
    }
  | {
      type: 'COLLECT_PRODUCTION';
      buildingInstanceId: string;
    }
  | {
      type: 'CANCEL_JOB';
      buildingInstanceId: string;
      index: number;
    }
  | {
      type: 'BUY_SLOT';
      buildingInstanceId: string;
    }
  | {
      type: 'USE_JAMU';
      target: JamuTarget;
    }
  | { type: 'BUY_ITEM'; id: string }
  | { type: 'WEAR'; kind: Wearable; id: string | null }
  | { type: 'BUY_JAMU' }
  | { type: 'BUY_CREW' }
  | { type: 'TOP_UP'; pack: number }
  | { type: 'CHOOSE_SPECIALITY'; workshopType: string; speciality: Speciality }
  | { type: 'SET_HELPER'; buildingInstanceId: string }
  | { type: 'ACCEPT_CONTRACT'; id: string }
  | { type: 'DELIVER_CONTRACT'; id: string; quantity: number }
  | { type: 'CONTRIBUTE'; projectId: string; kind: ContributionKind; itemId?: string; quantity: number }
  | {
      type: 'TAKE_OFFER';
      index: number;
    }
  | {
      type: 'UPGRADE_LUMBUNG';
    }
  | {
      type: 'LOAD_WAGON';
      index: number;
      timestampMs: number;
    }
  | {
      type: 'SWAP_WAGON';
      index: number;
    }
  | {
      type: 'UNLOAD_TRAIN';
    }
  | { type: 'LOAD_TRUCK'; index: number }
  | { type: 'SEND_TRUCK'; timestampMs: number }
  | { type: 'SWAP_TRUCK'; index: number }
  | { type: 'UNLOAD_TRUCK' }
  | { type: 'SAIL'; island: IslandId; timestampMs: number }
  | { type: 'UNLOAD_BOAT' }
  | { type: 'CELEBRATE'; step: number }
  | { type: 'PADDLE'; itemId: string; quantity: number }
  | {
      type: 'COMPLETE_ORDER';
      orderId: string;
    }
  | {
      type: 'SKIP_ORDER';
      orderId: string;
      timestampMs: number;
    }
  | { type: 'COLLECT_ALL' }
  | { type: 'RESTART_ALL'; timestampMs: number }
  | { type: 'SELL_SURPLUS' }
  | { type: 'ACCEPT_HAJATAN' }
  | { type: 'DELIVER_COURSE'; index: number }
  | { type: 'CLAIM_DISTRICT'; id: DistrictId }
  | { type: 'BUY_BOOST'; id: BoosterId }
  | { type: 'BUY_BUILDER' }
  | { type: 'BUY_STORAGE' }
  | { type: 'BUY_KEPENG_SLOT'; buildingInstanceId: string }
  | { type: 'FEED_TOWN'; itemId: string; quantity: number }
  | { type: 'COLLECT_TAX' }
  | { type: 'TOGGLE_RUNNING'; buildingInstanceId: string }
  | { type: 'UPGRADE_BUILDING'; buildingInstanceId: string }
  | { type: 'CLAIM_TASK'; index: number }
  | { type: 'CLAIM_CHEST' }
  | { type: 'CLAIM_WEEKLY' }
  | { type: 'SWAP_TASK'; index: number }
  | { type: 'CLAIM_LOGIN' }
  | { type: 'FILL_EXPRESS'; orderId: string }
  | {
      type: 'ADVANCE_TIME';
      nowMs: number;
    }
  | {
      type: 'HYDRATE_STATE';
      state: GameState;
    };

/** One command by its type, as a handler receives it. */
export type Command<T extends GameCommand['type']> = Extract<GameCommand, { type: T }>;

export interface CommandResult {
  ok: boolean;
  error?: string;
  building?: PlacedBuilding;
}


/** A house's surroundings can earn it more residents; what was earned is never taken back. */
function settleHouses(state: GameState): GameState {
  let gained = 0;
  // a bonus waits while the town is full, and arrives once there is room (GDD §4.7)
  const room = populationCap(state.world.buildings) - state.population;
  const buildings = state.world.buildings.map((b) => {
    if (b.definitionId !== 'rumah' || !isBuilt(b, state.lastSimAt)) return b;
    const bonus = Math.min(houseBonus(state.world, b, state.lastSimAt), (b.bonus ?? 0) + room - gained);
    if (bonus <= (b.bonus ?? 0)) return b;
    gained += bonus - (b.bonus ?? 0);
    return { ...b, bonus };
  });
  return gained ? { ...state, population: state.population + gained, world: { ...state.world, buildings } } : state;
}

/** Remembers each good the first time the town holds it. */
function settleKnown(state: GameState): GameState {
  const fresh = [...new Set(Object.keys(state.inventory.items).map(baseId))].filter((id) => !state.known.includes(id));
  return fresh.length ? { ...state, known: [...state.known, ...fresh] } : state;
}

/** Seasons start counting the first time the player is high enough to meet them. */
const settleSeason = (state: GameState): GameState =>
  state.seasonAnchor === null && state.level >= ECONOMY.introducedAtLevel.seasons ? { ...state, seasonAnchor: state.lastSimAt } : state;

export class GameController {
  state: GameState;
  /** What the last removal took, kept for ten seconds of game time. Never saved. */
  removal: { at: number; state: GameState; buildingId: string; refund: number; returned: Record<string, number> } | null = null;
  /** The town around the last committed layout, for the same ten-second undo. */
  arranged: { at: number; before: GameState; after: GameState } | null = null;
  /** Set while several steps are applied as one. */
  private held = false;
  readonly events = new EventBus();
  /** Dev server only: every timer is over as soon as it starts. */
  instant = false;
  /** Only an account earns Kepeng from playing; the app turns this off for a guest. */
  earnsKepeng = true;
  /** The Kepeng a guest is allowed to hold: what was loaded or bought, less what was spent. */
  purse = 0;
  private commandListeners = new Set<(command: GameCommand, result: CommandResult) => void>();
  private playerListeners = new Set<(command: GameCommand, result: CommandResult) => void>();
  /** How deep one command is running others. */
  private depth = 0;
  private stateListeners = new Set<(state: GameState) => void>();

  constructor(initialState: GameState) {
    this.state = this.refresh(initialState);
    this.purse = this.state.kepeng;
  }

  getState(): Readonly<GameState> {
    return this.state;
  }

  subscribeState(listener: (state: GameState) => void): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  /** One place keeps the board, the train and the daily lists current after any change. */
  private refresh(state: GameState): GameState {
    // buildings placed on a smaller plot take the bigger one they now have, when there is room
    return growPlots(settleRewardBox(settleMoveIn(refreshHajatan(refreshLeague(refreshTasks(refreshExpress(refreshMarket(refreshTrain(refillOrders(expireContracts(refreshRace(settleHouses(settleSeason(settleKnown(state)))))))))))))));
  }

  /** Takes on the state a rule returns, or reports why it refused. */
  settle(result: { ok: boolean; state: GameState; error?: string }): CommandResult {
    if (!result.ok) return { ok: false, error: result.error };
    this.state = result.state;
    this.notifyState();
    return { ok: true };
  }

  notifyState(): void {
    if (this.held) return;
    this.state = this.refresh(this.state);
    if (!this.earnsKepeng && this.state.kepeng > this.purse) this.state = { ...this.state, kepeng: this.purse };
    this.purse = this.state.kepeng;
    for (const listener of this.stateListeners) {
      listener(this.state);
    }
  }

  /** Applies build mode's steps all or none, without telling the screen between them. */
  arrange(steps: LayoutStep[]): CommandResult {
    const before = this.state;
    this.held = true;
    let result: CommandResult = { ok: true };
    for (const step of steps) {
      // a site can be cancelled from its sheet, but not rearranged
      const ids: string[] = step.type === 'CLEAR_SOIL' ? [] : step.type === 'MOVE_GROUP' ? step.buildingInstanceIds : [step.buildingInstanceId];
      const unbuilt = this.state.world.buildings.some((b) => ids.includes(b.instanceId) && !isBuilt(b, this.state.lastSimAt));
      result = unbuilt ? { ok: false, error: 'UNDER_CONSTRUCTION' } : this.apply(step);
      if (!result.ok) break;
    }
    this.held = false;
    if (!result.ok) this.state = before;
    return result;
  }

  /** Adds XP and pays each level reached once (GDD v3 §4.9). Call after the state update. */
  grantXp(gained: number): void {
    const xp = this.state.xp + Math.round(gained * xpFactor(this.state));
    const level = computeLevelFromXp(xp);
    const reached: number[] = [];
    for (let l = this.state.level + 1; l <= level; l++) reached.push(l);
    const reward = (l: number) => l * ECONOMY.levelUpKoinPerLevel;
    const materials = { ...this.state.materials };
    for (const l of reached) {
      for (const [id, qty] of Object.entries(levelUpMaterials(l))) materials[id] = (materials[id] ?? 0) + qty;
    }
    this.state = {
      ...this.state,
      xp,
      materials,
      level: Math.max(level, this.state.level),
      kepeng: this.state.kepeng + reached.length * ECONOMY.store.earned.perLevelUp,
      currency: this.state.currency + reached.reduce((sum, l) => sum + reward(l), 0),
    };
    for (const l of reached) {
      this.events.emit({
        type: 'LEVEL_UP',
        newLevel: l,
        rewardKoin: reward(l),
        materials: levelUpMaterials(l),
        unlocked: unlocksAt(l),
      });
    }
  }

  /** Runs one command per id; succeeds if any did, else reports the first failure. */
  each(ids: string[], run: (id: string) => CommandResult): CommandResult {
    let done = false;
    let error: string | undefined;
    for (const id of ids) {
      const res = run(id);
      if (res.ok) done = true;
      else error ??= res.error;
    }
    return done ? { ok: true } : { ok: false, error };
  }

  /** Told of every command and how it went, for feedback such as sound. */
  onCommand(listener: (command: GameCommand, result: CommandResult) => void): () => void {
    this.commandListeners.add(listener);
    return () => this.commandListeners.delete(listener);
  }

  /** Told only of what was asked for from outside, not the steps a command takes by itself: what a replay needs. */
  onPlayerCommand(listener: (command: GameCommand, result: CommandResult) => void): () => void {
    this.playerListeners.add(listener);
    return () => this.playerListeners.delete(listener);
  }

  dispatch(command: GameCommand): CommandResult {
    this.depth++;
    let result: CommandResult;
    try {
      result = this.apply(command);
    } finally {
      this.depth--;
    }
    // anything else done since a layout was committed makes it too late to take back
    if (result.ok && !['ADVANCE_TIME', 'COMMIT_LAYOUT', 'UNDO_REMOVE'].includes(command.type)) this.arranged = null;
    if (this.instant) {
      const next = finishAllTimers(this.state);
      if (next !== this.state) {
        this.state = next;
        this.notifyState();
      }
    }
    for (const listener of this.commandListeners) listener(command, result);
    if (this.depth === 0) for (const listener of this.playerListeners) listener(command, result);
    return result;
  }

  apply(command: GameCommand): CommandResult {
    switch (command.type) {
      case 'HYDRATE_STATE': {
        this.removal = null;
        this.arranged = null;
        this.state = command.state;
        this.purse = command.state.kepeng;
        this.notifyState();
        return { ok: true };
      }
      case 'PLACE_BUILDING':
        return world.onPlaceBuilding(this, command);
      case 'ROTATE_BUILDING':
        return world.onRotateBuilding(this, command);
      case 'MOVE_BUILDING':
        return world.onMoveBuilding(this, command);
      case 'REMOVE_BUILDING':
        return world.onRemoveBuilding(this, command);
      case 'MOVE_GROUP':
        return world.onMoveGroup(this, command);
      case 'STORE_BUILDING':
        return this.settle(storeBuilding(this.state, command.buildingInstanceId));
      case 'PLACE_STORED':
        return this.settle(placeStored(this.state, command.buildingInstanceId, command.originX, command.originY));
      case 'SELL_BUILDING':
        return this.settle(sellBuilding(this.state, command.buildingInstanceId));
      case 'COMMIT_LAYOUT':
        return world.onCommitLayout(this, command);
      case 'REPLACE_BUILDING':
        return world.onReplaceBuilding(this, command);
      case 'UPGRADE_HOUSE':
        return world.onUpgradeHouse(this, command);
      case 'START_LOGGING':
      case 'HAUL_LOGS':
      case 'SHARPEN_AXE':
      case 'BUY_TOOL':
      case 'START_GATHERING':
      case 'HAUL_GATHERING':
        return world.onLogging(this, command);
      case 'UNDO_REMOVE':
        return world.onUndoRemove(this, command);
      case 'REMOVE_ROAD':
        return world.onRemoveRoad(this, command);
      case 'CLEAR_SOIL':
        return world.onClearSoil(this, command);
      case 'SELL_MATERIAL':
        return world.onSellMaterial(this, command);
      case 'PLANT_CROP':
        return farm.onPlantCrop(this, command);
      case 'HARVEST_CROP':
        return farm.onHarvestCrop(this, command);
      case 'PLANT_MANY':
        return farm.onPlantMany(this, command);
      case 'HARVEST_MANY':
        return farm.onHarvestMany(this, command);
      case 'SELL_ITEM':
        return farm.onSellItem(this, command);
      case 'FEED_ANIMAL':
        return farm.onFeedAnimal(this, command);
      case 'COLLECT_ANIMAL_PRODUCT':
        return farm.onCollectAnimalProduct(this, command);
      case 'START_PRODUCTION':
        return workshop.onStartProduction(this, command);
      case 'COLLECT_PRODUCTION':
        return workshop.onCollectProduction(this, command);
      case 'CANCEL_JOB':
        return workshop.onCancelJob(this, command);
      case 'BUY_SLOT':
        return workshop.onBuySlot(this, command);
      case 'USE_JAMU':
        return workshop.onUseJamu(this, command);
      case 'TAKE_OFFER':
        return trade.onTakeOffer(this, command);
      case 'UPGRADE_LUMBUNG':
        return workshop.onUpgradeLumbung(this, command);
      case 'LOAD_WAGON':
        return trade.onLoadWagon(this, command);
      case 'SWAP_WAGON':
        return trade.onSwapWagon(this, command);
      case 'UNLOAD_TRAIN':
        return trade.onUnloadTrain(this, command);
      case 'COMPLETE_ORDER':
        return trade.onCompleteOrder(this, command);
      case 'LOAD_TRUCK':
        return trade.onLoadTruck(this, command);
      case 'SEND_TRUCK':
        return trade.onSendTruck(this, command);
      case 'SWAP_TRUCK':
        return trade.onSwapTruck(this, command);
      case 'UNLOAD_TRUCK':
        return trade.onUnloadTruck(this, command);
      case 'SAIL':
        return trade.onSail(this, command);
      case 'UNLOAD_BOAT':
        return trade.onUnloadBoat(this, command);
      case 'CELEBRATE':
        return town.onCelebrate(this, command);
      case 'PADDLE':
        return town.onPaddle(this, command);
      case 'BUY_ITEM':
        return town.onBuyItem(this, command);
      case 'WEAR':
        return town.onWear(this, command);
      case 'BUY_JAMU':
        return town.onBuyJamu(this, command);
      case 'BUY_CREW':
        return town.onBuyCrew(this, command);
      case 'TOP_UP':
        return town.onTopUp(this, command);
      case 'CHOOSE_SPECIALITY':
        return town.onChooseSpeciality(this, command);
      case 'SET_HELPER':
        return town.onSetHelper(this, command);
      case 'ACCEPT_CONTRACT':
        return town.onAcceptContract(this, command);
      case 'DELIVER_CONTRACT':
        return town.onDeliverContract(this, command);
      case 'CONTRIBUTE':
        return town.onContribute(this, command);
      case 'SKIP_ORDER':
        return trade.onSkipOrder(this, command);
      case 'COLLECT_ALL': {
        // a full lumbung stops some of them; the rest still come in
        let done = false;
        let error: string | undefined = 'NOTHING_READY';
        for (const next of readyThings(this.state)) {
          const res = this.dispatch(next);
          if (res.ok) done = true;
          else error = res.error;
        }
        return done ? { ok: true } : { ok: false, error };
      }

      case 'RESTART_ALL': {
        // one slot each per pass, so shared ingredients spread across the workshops
        let done = false;
        for (let more = true; more; ) {
          more = false;
          for (const next of restartable(this.state)) {
            if (this.dispatch({ ...next, timestampMs: command.timestampMs } as GameCommand).ok) more = done = true;
          }
        }
        return done ? { ok: true } : { ok: false, error: 'NOTHING_READY' };
      }

      case 'SELL_SURPLUS': {
        // a few of each stack stay back for orders, starred stacks included
        let done = false;
        for (const [itemId, quantity] of Object.entries(this.state.inventory.items)) {
          const extra = quantity - ECONOMY.surplusKeep;
          if (extra > 0) done = this.dispatch({ type: 'SELL_ITEM', itemId, quantity: extra }).ok || done;
        }
        return done ? { ok: true } : { ok: false, error: 'NOTHING_READY' };
      }

      case 'CLAIM_TASK':
      case 'CLAIM_CHEST':
      case 'CLAIM_WEEKLY':
        return daily.onClaim(this, command);

      case 'SWAP_TASK':
        return this.settle(swapTask(this.state, command.index));

      case 'CLAIM_LOGIN':
        return this.settle(claimLogin(this.state));

      case 'FILL_EXPRESS':
        return daily.onFillExpress(this, command);

      case 'FEED_TOWN':
        return this.settle(feedTown(this.state, command.itemId, command.quantity));

      case 'COLLECT_TAX': {
        // a happy village's tax also counts for the league
        const paid = collectTax(this.state);
        return this.settle(paid.ok ? { ...paid, state: addPoints(paid.state, taxPoints(this.state)) } : paid);
      }

      case 'TOGGLE_RUNNING':
        return this.settle(toggleRunning(this.state, command.buildingInstanceId));

      case 'UPGRADE_BUILDING':
        return this.settle(upgradeBuilding(this.state, command.buildingInstanceId));

      case 'ACCEPT_HAJATAN':
        return this.settle(acceptHajatan(this.state));

      case 'DELIVER_COURSE': {
        const res = deliverCourse(this.state, command.index);
        if (!res.ok) return { ok: false, error: res.error };
        this.state = res.state;
        this.grantXp(res.xp);
        this.notifyState();
        return { ok: true };
      }

      case 'CLAIM_DISTRICT':
        return this.settle(claimDistrict(this.state, command.id));

      case 'BUY_BOOST':
        return this.settle(buyBoost(this.state, command.id));

      case 'BUY_BUILDER':
        return this.settle(buyBuilder(this.state));

      case 'BUY_KEPENG_SLOT':
        return this.settle(buyKepengSlot(this.state, command.buildingInstanceId));

      case 'BUY_STORAGE':
        return this.settle(buyStorage(this.state));

      case 'ADVANCE_TIME': {
        const { state: nextState } = advanceSimulation(this.state, command.nowMs);
        if (nextState !== this.state) {
          this.state = nextState;
          this.notifyState();
        }
        // neighbours who help collect their workshop as soon as a job is done
        for (const buildingInstanceId of this.state.helped) this.apply({ type: 'COLLECT_PRODUCTION', buildingInstanceId });
        return { ok: true };
      }
    }
  }
}
