import { readVillageName, writeVillageName } from '@/persistence/villageName';
import type { SaveProblem } from '@/persistence/save-manager/saveManager';
import { openDraft, type Draft } from '@/application/layoutDraft';
import { create } from 'zustand';
import type { GameState } from '@/domain/world/starterWorld';
import type { GridCoord } from '@/shared/math/isometric';
import type { Locale } from '@/data/localization/strings';
import type { GameCommand, CommandResult } from '@/application/controllers/gameController';

export interface GameUiStore {
  snapshot: GameState | null;
  selectedTile: GridCoord | null;
  selectedBuildingInstanceId: string | null;
  placingBuildingId: string | null;
  /** The crop being sown by dragging over fields; null outside that mode. */
  sowing: string | null;
  startSowing: (cropId: string) => void;
  /** Set while relocating an existing building; placingBuildingId then names its type. */
  movingInstanceId: string | null;
  startMoving: (instanceId: string, definitionId: string) => void;
  buildMenuOpen: boolean;
  inventoryOpen: boolean;
  ordersOpen: boolean;
  cloudOpen: boolean;
  /** Not signed in: no Kepeng is earned from playing. */
  guest: boolean;
  setGuest: (guest: boolean) => void;
  /** Another device is playing this account; only a reload takes it back. */
  elsewhere: boolean;
  setElsewhere: () => void;
  /** Why this device is not keeping the town; null while it is. */
  saveProblem: SaveProblem | null;
  setSaveProblem: (problem: SaveProblem | null) => void;
  settingsOpen: boolean;
  /** The kampung's name, shown on the level badge; empty until the start screen has one. */
  villageName: string;
  setVillageName: (name: string) => void;
  /** The weekly leaderboard window. */
  boardOpen: boolean;
  toggleBoard: () => void;
  reducedMotion: boolean;
  /** Opt-in notices while the game is in the background. */
  reminders: boolean;
  /** Build mode's draft while it is open, and the building picked up in it. */
  build: Draft | null;
  buildPick: string | null;
  /** The selection while moving many; null when moving one at a time. */
  buildGroup: string[] | null;
  /** Bare soil tiles picked in "select many", as "x,y". */
  soilPick: string[];
  toggleSoil: (keys: string[]) => void;
  /** The tile under the finger or the keyboard's cursor in build mode. */
  buildCursor: { x: number; y: number } | null;
  setBuildGroup: (group: string[] | null) => void;
  setBuildCursor: (cursor: { x: number; y: number } | null) => void;
  enterBuild: () => void;
  setBuild: (build: Draft) => void;
  pickInBuild: (instanceId: string | null) => void;
  leaveBuild: () => void;
  /** What the undo toast takes back. */
  undoKind: 'remove' | 'layout';
  toggleReminders: () => Promise<void>;
  lastError: string | null;
  setLastCrop: (cropId: string) => void;
  /** The crop chosen most recently, for "plant all". */
  lastCropId: string | null;
  /** Spend a compost on each field planted from now on. */
  useCompost: boolean;
  toggleCompost: () => void;
  /** Turns the day and night cycle off (GDD §13.11), remembered between visits. */
  alwaysDay: boolean;
  toggleAlwaysDay: () => void;
  locale: Locale;
  dispatch: ((cmd: GameCommand) => CommandResult) | null;
  setDispatch: (fn: (cmd: GameCommand) => CommandResult) => void;
  setSnapshot: (snapshot: GameState) => void;
  setSelectedTile: (tile: GridCoord | null, buildingInstanceId: string | null) => void;
  startPlacing: (definitionId: string) => void;
  cancelPlacing: () => void;
  toggleBuildMenu: () => void;
  toggleInventory: () => void;
  toggleOrders: () => void;
  townOpen: boolean;
  /** Which part of the Kampung hub is showing; null is the grid of cards. */
  townSection: string | null;
  /** The button the beginner tips are pointing at, if any. */
  spot: 'build' | 'orders' | null;
  setSpot: (spot: 'build' | 'orders' | null) => void;
  openTown: (section: string | null) => void;
  toggleTown: () => void;
  /** Puts away whatever is open (Escape). */
  closePanels: () => void;
  toggleCloud: () => void;
  toggleSettings: () => void;
  toggleReducedMotion: () => void;
  setLastError: (error: string | null) => void;
  toggleLocale: () => void;
  /** Game time of the last removal, while it can still be undone. */
  removedAt: number | null;
  setRemovedAt: (at: number | null, kind?: 'remove' | 'layout') => void;
  /** Counts presses of the Home button; the scene moves the camera on each. */
  homeRequests: number;
  goHome: () => void;
  /** Shows, over each house, how many of its needs are met. */
  needsView: boolean;
  toggleNeedsView: () => void;
  /** The town rank just reached, announced once. */
  /** Good news announced once: a sentence key and the key of what it is about. */
  news: [string, string] | null;
  setNews: (news: [string, string] | null) => void;
}

const LOCALE_KEY = 'kk_locale';
const readLocale = (): Locale => {
  try {
    return globalThis.localStorage?.getItem(LOCALE_KEY) === 'en' ? 'en' : 'id';
  } catch {
    return 'id';
  }
};

export const useGameStore = create<GameUiStore>((set, get) => ({
  snapshot: null,
  removedAt: null,
  setRemovedAt: (removedAt, undoKind = 'remove') => set({ removedAt, undoKind }),
  homeRequests: 0,
  needsView: false,
  toggleNeedsView: () => set((s) => ({ needsView: !s.needsView })),
  news: null,
  setNews: (news) => set({ news }),
  goHome: () => set((s) => ({ homeRequests: s.homeRequests + 1 })),
  selectedTile: null,
  selectedBuildingInstanceId: null,
  placingBuildingId: null,
  sowing: null,
  startSowing: (sowing) => {
    get().cancelPlacing();
    get().closePanels();
    set({ sowing });
  },
  movingInstanceId: null,
  startMoving: (movingInstanceId, placingBuildingId) =>
    set({
      movingInstanceId,
      placingBuildingId,
      sowing: null,
      selectedBuildingInstanceId: null,
      lastError: null,
    }),
  buildMenuOpen: false,
  inventoryOpen: false,
  ordersOpen: false,
  cloudOpen: false,
  settingsOpen: false,
  boardOpen: false,
  reducedMotion:
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  lastError: null,
  setLastCrop: (lastCropId) => set({ lastCropId }),
  lastCropId: null,
  useCompost: false,
  toggleCompost: () => set((s) => ({ useCompost: !s.useCompost })),
  alwaysDay: false,
  toggleAlwaysDay: () =>
    set((s) => {
      globalThis.localStorage?.setItem('kk_always_day', s.alwaysDay ? '0' : '1');
      return { alwaysDay: !s.alwaysDay };
    }),
  build: null,
  buildPick: null,
  enterBuild: () => {
    get().cancelPlacing();
    get().closePanels();
    set({ build: openDraft(), buildPick: null, buildGroup: null, soilPick: [], buildCursor: null, removedAt: null });
  },
  setBuild: (build) => set({ build }),
  pickInBuild: (buildPick) => set({ buildPick, lastError: null }),
  buildGroup: null,
  soilPick: [],
  // one tile flips; a box of them only adds
  toggleSoil: (keys) => set(({ soilPick }) => ({
    soilPick: keys.length === 1 && soilPick.includes(keys[0]) ? soilPick.filter((k) => k !== keys[0]) : [...new Set([...soilPick, ...keys])],
    lastError: null,
  })),
  buildCursor: null,
  setBuildGroup: (buildGroup) => set({ buildGroup, soilPick: [], buildPick: null, lastError: null }),
  setBuildCursor: (cursor) => {
    const now = get().buildCursor;
    if (now?.x !== cursor?.x || now?.y !== cursor?.y) set({ buildCursor: cursor });
  },
  leaveBuild: () => set({ build: null, buildPick: null, buildGroup: null, soilPick: [], buildCursor: null, lastError: null }),
  undoKind: 'remove',
  reminders: false,
  toggleReminders: async () => {
    // turned on only once the browser allows it
    const on = !get().reminders && (await globalThis.Notification?.requestPermission()) === 'granted';
    globalThis.localStorage?.setItem('kk_reminders', on ? '1' : '0');
    set({ reminders: on });
  },
  locale: readLocale(),
  dispatch: null,
  setDispatch: (dispatch) => set({ dispatch }),
  setSnapshot: (snapshot) => set({ snapshot }),
  guest: false,
  setGuest: (guest) => set({ guest }),
  elsewhere: false,
  setElsewhere: () => set({ elsewhere: true }),
  saveProblem: null,
  // every save reports, once a second: only a change is worth redrawing for
  setSaveProblem: (saveProblem) => set((s) => (s.saveProblem === saveProblem ? s : { saveProblem })),
  setSelectedTile: (selectedTile, selectedBuildingInstanceId) =>
    set({
      selectedTile,
      selectedBuildingInstanceId,
      // a building's sheet is the one dialog: it puts the others away
      ...(selectedBuildingInstanceId
        ? { townOpen: false, buildMenuOpen: false, inventoryOpen: false, ordersOpen: false, cloudOpen: false, settingsOpen: false, boardOpen: false }
        : {}),
    }),
  startPlacing: (definitionId) =>
    set({
      placingBuildingId: definitionId,
      sowing: null,
      movingInstanceId: null,
      townOpen: false,
      buildMenuOpen: false,
      inventoryOpen: false,
      ordersOpen: false,
      cloudOpen: false,
      settingsOpen: false,
      boardOpen: false,
      selectedBuildingInstanceId: null,
      lastError: null,
    }),
  cancelPlacing: () => set({ sowing: null, placingBuildingId: null, movingInstanceId: null, lastError: null }),
  toggleBuildMenu: () =>
    set((s) => ({
      buildMenuOpen: !s.buildMenuOpen,
      townOpen: false,
      selectedBuildingInstanceId: null,
      inventoryOpen: false,
      ordersOpen: false,
      cloudOpen: false,
      settingsOpen: false,
      boardOpen: false,
      lastError: null,
    })),
  toggleInventory: () =>
    set((s) => ({
      inventoryOpen: !s.inventoryOpen,
      townOpen: false,
      selectedBuildingInstanceId: null,
      buildMenuOpen: false,
      ordersOpen: false,
      cloudOpen: false,
      settingsOpen: false,
      boardOpen: false,
      lastError: null,
    })),
  toggleOrders: () =>
    set((s) => ({
      ordersOpen: !s.ordersOpen,
      townOpen: false,
      selectedBuildingInstanceId: null,
      buildMenuOpen: false,
      inventoryOpen: false,
      cloudOpen: false,
      settingsOpen: false,
      boardOpen: false,
      lastError: null,
    })),
  townSection: null,
  spot: null,
  setSpot: (spot) => set({ spot }),
  openTown: (townSection) => {
    get().closePanels();
    set({ townOpen: true, townSection });
  },
  toggleTown: () =>
    set((s) => ({
      townOpen: !s.townOpen,
      townSection: null,
      selectedBuildingInstanceId: null,
      buildMenuOpen: false,
      inventoryOpen: false,
      ordersOpen: false,
      cloudOpen: false,
      settingsOpen: false,
      boardOpen: false,
      lastError: null,
    })),
  townOpen: false,
  closePanels: () =>
    set({
      buildMenuOpen: false,
      inventoryOpen: false,
      ordersOpen: false,
      townOpen: false,
      cloudOpen: false,
      settingsOpen: false,
      boardOpen: false,
      selectedBuildingInstanceId: null,
      lastError: null,
      selectedTile: null,
    }),
  toggleCloud: () =>
    set((s) => ({
      cloudOpen: !s.cloudOpen,
      townOpen: false,
      selectedBuildingInstanceId: null,
      buildMenuOpen: false,
      inventoryOpen: false,
      ordersOpen: false,
      settingsOpen: false,
      boardOpen: false,
      lastError: null,
    })),
  villageName: readVillageName(),
  setVillageName: (villageName) => {
    writeVillageName(villageName);
    set({ villageName });
  },
  toggleBoard: () => {
    const open = !get().boardOpen;
    get().closePanels();
    set({ boardOpen: open });
  },
  toggleSettings: () =>
    set((s) => ({
      settingsOpen: !s.settingsOpen,
      boardOpen: false,
      townOpen: false,
      selectedBuildingInstanceId: null,
      buildMenuOpen: false,
      inventoryOpen: false,
      ordersOpen: false,
      cloudOpen: false,
      lastError: null,
    })),
  toggleReducedMotion: () =>
    set((s) => ({ reducedMotion: !s.reducedMotion })),
  setLastError: (lastError) => set({ lastError }),
  toggleLocale: () =>
    set((s) => {
      const locale = s.locale === 'id' ? 'en' : 'id';
      try {
        globalThis.localStorage?.setItem(LOCALE_KEY, locale);
      } catch {
        // without storage the choice lasts until the page is closed
      }
      return { locale };
    }),
}));
