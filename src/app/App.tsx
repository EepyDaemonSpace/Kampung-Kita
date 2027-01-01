import React, { useEffect, useRef, useState } from 'react';
import * as Phaser from 'phaser';
import { Analytics } from '@vercel/analytics/react';
import { startEngagement } from '@/app/engagement';
import { GameController } from '@/application/controllers/gameController';
import {
  advanceSimulation,
  type SimulationSummary,
} from '@/domain/simulation/coordinator';
import { createInitialGameState } from '@/domain/world/starterWorld';
import { rankOf } from '@/domain/town/rank';
import { soundEngine, soundFor } from '@/game/audio/soundEngine';
import { PIXEL_RATIO } from '@/game/rendering/pixelRatio';
import { WorldScene } from '@/game/scenes/WorldScene';
import { IndexedDbSaveAdapter } from '@/persistence/indexeddb/idbSaveAdapter';
import { cloudAdapter, cloudSync } from '@/app/cloud';
import { TownSync } from '@/application/townSync';
import { createSavePayload, type SavePayload } from '@/persistence/migrations/saveSchema';
import { SaveManager } from '@/persistence/save-manager/saveManager';
import { MainHud } from '@/ui/hud/MainHud';
import { fly, rewardsBetween, watchTouches } from '@/ui/fx/rewards';
import type { GameState } from '@/domain/world/starterWorld';
import { playlog } from '@/persistence/playlog';
import { WelcomeCard } from '@/ui/panels/WelcomeCard';
import { ECONOMY } from '@/data/balance/economy';
import { FestivalModal } from '@/ui/panels/FestivalModal';
import { LevelUpModal, type LevelUp } from '@/ui/panels/LevelUpModal';
import { BuildMenu } from '@/ui/panels/BuildMenu';
import { CloudSyncModal } from '@/ui/panels/CloudSyncModal';
import { PlayersBoard } from '@/ui/panels/PlayersBoard';
import { StartGate } from '@/ui/panels/StartGate';
import { ContextualPanel } from '@/ui/panels/ContextualPanel';
import { InventoryPanel } from '@/ui/panels/InventoryPanel';
import { LoggingPanel } from '@/ui/panels/LoggingPanel';
import { OfflineSummaryModal } from '@/ui/panels/OfflineSummaryModal';
import { PlayingElsewhere } from '@/ui/panels/AlreadyOpen';
import { OrdersPanel } from '@/ui/panels/OrdersPanel';
import { TownPanel } from '@/ui/panels/TownPanel';
import { SettingsModal } from '@/ui/panels/SettingsModal';
import { useGameStore } from '@/ui/stores/useGameStore';
import { BuildModeBar } from '@/ui/hud/BuildModeBar';
import { healthyPlay } from '@/app/reminders';
import { hideSplash } from '@/app/splash';
import { readyThings } from '@/domain/town/ready';

// only the deployed site counts visits: dev, localhost previews and the single-file build load no script
const countsVisits =
  import.meta.env.PROD && location.protocol.startsWith('http') && !['localhost', '127.0.0.1'].includes(location.hostname);
// the sign-in redirect carries tokens in the address, so only the path is sent
const pathOnly = <E extends { url: string }>(event: E): E => ({ ...event, url: event.url.split(/[?#]/)[0]! });

export function App(): React.ReactElement {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const [offlineSummary, setOfflineSummary] = useState<SimulationSummary | null>(
    null,
  );

  const arranging = useGameStore((s) => s.build !== null);
  const [levelUp, setLevelUp] = useState<LevelUp | null>(null);
  const [festival, setFestival] = useState<'balai' | 'candi' | 'finale' | null>(null);

  useEffect(() => startEngagement(), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && useGameStore.getState().closePanels();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const parent = containerRef.current;
    if (!parent || gameRef.current) return;

    const controller = new GameController(createInitialGameState());
    // no waiting while developing; tests and every build keep the real timers
    controller.instant = import.meta.env.MODE === 'development';
    const saveManager = new SaveManager(new IndexedDbSaveAdapter(), (problem) => useGameStore.getState().setSaveProblem(problem));
    // a failed save is told to the player, and the next one tries again
    const saveHere = (now?: number) => void saveManager.saveGame(controller.getState(), now).catch((error: unknown) => console.warn('save failed:', error));
    // Kepeng from playing is for accounts: a guest until the stored sign-in says otherwise
    let userId: string | null = null;
    const setUser = (id: string | null, guest: boolean) => {
      userId = id;
      controller.earnsKepeng = !guest;
      useGameStore.getState().setGuest(guest);
    };
    setUser(null, true);
    const unsubSession = cloudAdapter.onSessionChange(setUser);
    // ADR-0006, off unless the build asks: 'watch' compares with the server's town, 'on' makes it the real one
    const serverTown = import.meta.env.VITE_SERVER_TOWN as 'on' | 'watch' | undefined;
    if (serverTown) controller.instant = false;
    const townSync =
      serverTown && cloudAdapter.isConfigured()
        ? new TownSync({
            controller,
            mode: serverTown === 'on' ? 'apply' : 'watch',
            send: (request) => cloudAdapter.callTown(request),
            store: localStorage,
            userId: () => userId,
            save: () => createSavePayload(controller.getState(), saveManager.getRevision(), Date.now()),
            notify: (code) => (code === 'PLAYING_ELSEWHERE' ? useGameStore.getState().setElsewhere() : useGameStore.getState().setLastError(code)),
          })
        : null;
    const unsubTown = townSync?.start();
    const townIsReal = serverTown === 'on';
    // guests are checked too, under a silent account; without a connection it is asked for again later
    const syncTown = () => (townSync ? cloudAdapter.ensureGuestAccount().then(() => townSync.flush()).catch(() => undefined) : undefined);
    void cloudAdapter.finishLink();
    const store = useGameStore.getState();
    store.setDispatch((cmd) => controller.dispatch(cmd));
    store.setSnapshot(controller.getState());

    const unsubEvents = controller.events.subscribe((ev) => {
      switch (ev.type) {
        case 'BUILDING_PLACED':
          soundEngine.play('build');
          break;
        case 'CROP_PLANTED':
          soundEngine.play('plant');
          break;
        case 'CROP_HARVESTED':
          soundEngine.play('harvest');
          break;
        case 'PRODUCTION_COLLECTED':
          soundEngine.play('collect');
          break;
        case 'ORDER_COMPLETED':
          soundEngine.play('motorbike');
          break;
        case 'LEVEL_UP':
          // the end of the unlock table: a feast, and the road goes on
          if (ev.newLevel === ECONOMY.maxLevel) setFestival('finale');
          soundEngine.play('level_up');
          soundEngine.celebrate();
          // Several levels at once show as one popup with everything they opened.
          setLevelUp((prev) => ({
            level: ev.newLevel,
            rewardKoin: (prev?.rewardKoin ?? 0) + ev.rewardKoin,
            unlocked: [...(prev?.unlocked ?? []), ...ev.unlocked],
            materials: Object.fromEntries(
              [...new Set([...Object.keys(prev?.materials ?? {}), ...Object.keys(ev.materials)])].map((id) => [
                id,
                (prev?.materials[id] ?? 0) + (ev.materials[id] ?? 0),
              ]),
            ),
          }));
          break;
      }
    });

    const unsubCommands = controller.onCommand((command, result) => {
      const sound = soundFor(command.type, result.ok);
      if (sound) soundEngine.play(sound);
    });
    const unlockSound = (e: Event) => {
      soundEngine.unlock();
      if (e.type === 'pointerdown' && (e.target as Element).closest?.('button')) soundEngine.play('tap');
    };
    window.addEventListener('pointerdown', unlockSound);
    window.addEventListener('keydown', unlockSound);

    // a local playtest log: sessions, levels reached and screens opened
    playlog.add('session', 'start');
    const unsubLevels = controller.events.subscribe((event) => {
      if (event.type === 'LEVEL_UP') playlog.add('level', event.newLevel);
    });
    const unsubScreens = useGameStore.subscribe((now, before) => {
      for (const screen of ['buildMenuOpen', 'inventoryOpen', 'ordersOpen', 'townOpen', 'settingsOpen', 'boardOpen'] as const) {
        if (now[screen] && !before[screen]) playlog.add('screen', screen.replace('Open', ''));
      }
    });

    // gains fly from the touch to the bar that counts them
    const unwatch = watchTouches();
    let last: GameState | null = null;
    const unsubFlights = controller.subscribeState((state) => {
      if (last && !useGameStore.getState().reducedMotion) {
        const rewards = rewardsBetween(last, state);
        // after React has drawn the new numbers
        if (rewards.length) requestAnimationFrame(() => fly(rewards));
      }
      last = state;
    });

    let saveQueued = false;
    const triggerSave = () => {
      if (saveQueued) return;
      saveQueued = true;
      queueMicrotask(() => {
        saveQueued = false;
        saveHere();
      });
    };

    // announce a new town rank or a finished project once; a loaded town announces nothing
    let rank: string | null = null;
    let finished: string[] | null = null;
    const announce = (news: [string, string]) => {
      useGameStore.getState().setNews(news);
      soundEngine.celebrate();
      window.setTimeout(() => useGameStore.getState().setNews(null), 6000);
    };
    const unsubState = controller.subscribeState(() => {
      const now = rankOf(controller.getState().population);
      if (rank !== null && now !== rank) announce(['rank.reached', `rank.${now}`]);
      rank = now;
      const done = Object.entries(controller.getState().projects).filter(([, p]) => p.done).map(([id]) => id);
      const latest = finished && done.find((id) => !finished!.includes(id));
      // every tier of the endless fund shares one name
      if (latest) announce([latest === 'balai_desa' || latest === 'candi' ? 'project.festival' : 'project.done', latest.startsWith('dana_') ? 'project.dana' : `project.${latest}`]);
      if (latest === 'balai_desa') setFestival('balai');
      // the last of the eras: the culture finale
      if (latest === 'candi') setFestival('candi');
      finished = done;
      useGameStore.getState().setSnapshot(controller.getState());
      triggerSave();
    });

    // a signed-in player's town also goes online; nothing is sent before the stored town has arrived
    let synced = false;
    const syncOnline = async (local: SavePayload | null) => {
      const result = await cloudSync.run(local);
      if (result.kind === 'download' && !disposed) {
        controller.dispatch({ type: 'HYDRATE_STATE', state: advanceSimulation(result.cloud.state, Date.now()).state });
        await cloudSync.accept(result.cloud);
      }
      // two towns differ: the account window asks which to keep
      if (result.kind === 'conflict' && !useGameStore.getState().cloudOpen) useGameStore.getState().toggleCloud();
    };
    const saveEverywhere = () => {
      const now = Date.now();
      saveHere(now);
      if (synced && !townIsReal && !useGameStore.getState().cloudOpen) void syncOnline(createSavePayload(controller.getState(), saveManager.getRevision() + 1, now));
      if (synced) void syncTown();
    };
    const onlineSaveTimer = window.setInterval(saveEverywhere, 60_000);

    // Hydrate guest save from IndexedDB & apply bounded offline progression
    let disposed = false;
    // the sign-in is read first, so what settles while the town loads is paid to an account
    const session = cloudAdapter.getSessionUser().catch(() => null);
    const saveRead = saveManager.loadGame(session);
    void Promise.all([saveRead, session]).then(([loaded, user]) => {
      if (disposed) return;
      if (user) setUser(user.id, user.guest);
      // after the town is on screen, so the server's answer is not written over by the device's save
      const begin = () => {
        if (townIsReal) {
          synced = true;
          void syncTown();
          return;
        }
        void syncOnline(loaded && createSavePayload(loaded.state, loaded.revision, loaded.savedAt)).finally(() => {
          synced = true;
          void syncTown();
        });
      };
      if (!loaded) return begin();
      const { state: caughtUp, summary } = advanceSimulation(
        loaded.state,
        Date.now(),
      );
      controller.dispatch({ type: 'HYDRATE_STATE', state: caughtUp });
      begin();
      const finished = summary.cropsReady + summary.jobsDone + summary.animalsReady;
      if (summary.elapsedMs >= 10_000 && finished > 0) {
        setOfflineSummary(summary);
      }
    });

    const tickHealthy = healthyPlay();
    const simTimer = window.setInterval(() => {
      controller.dispatch({ type: 'ADVANCE_TIME', nowMs: Date.now() });
      tickHealthy(readyThings(controller.getState()).length);
    }, 1000);

    const fallbackSaveTimer = window.setInterval(saveHere, 45_000);

    const onVisibilityChange = () => {
      // coming back: find out at once if another device took over
      if (document.visibilityState === 'visible') void syncTown();
      soundEngine.setHidden(document.visibilityState === 'hidden');
      if (document.visibilityState === 'hidden') {
        saveEverywhere();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    const onOnline = () => void syncTown();
    window.addEventListener('online', onOnline);

    // the splash leaves once both the town and its pictures are here
    const scene = new WorldScene(controller, () => void saveRead.finally(hideSplash));
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent,
      // drawn at the screen's own sharpness, then shown at CSS size
      width: Math.round((parent.clientWidth || 1280) * PIXEL_RATIO),
      height: Math.round((parent.clientHeight || 720) * PIXEL_RATIO),
      backgroundColor: '#588743',
      scale: {
        mode: Phaser.Scale.NONE,
        zoom: 1 / PIXEL_RATIO,
      },
      scene: [scene],
      // sound is soundEngine's work: Phaser would open a second audio context at once
      audio: { noAudio: true },
    });

    gameRef.current = game;
    const resize = new ResizeObserver(() => {
      if (parent.clientWidth && parent.clientHeight) {
        game.scale.resize(Math.round(parent.clientWidth * PIXEL_RATIO), Math.round(parent.clientHeight * PIXEL_RATIO));
      }
    });
    resize.observe(parent);
    return () => {
      disposed = true;
      unsubSession();
      unsubTown?.();
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.clearInterval(simTimer);
      window.clearInterval(fallbackSaveTimer);
      window.clearInterval(onlineSaveTimer);
      unsubEvents();
      unsubLevels();
      unsubFlights();
      unwatch();
      unsubScreens();
      unsubState();
      unsubCommands();
      window.removeEventListener('pointerdown', unlockSound);
      window.removeEventListener('keydown', unlockSound);
      resize.disconnect();
      game.destroy(true);
      gameRef.current = null;
    };
  }, []);

  return (
    <>
      {countsVisits && <Analytics beforeSend={pathOnly} />}
      <div id="phaser-container" ref={containerRef} />
      <div id="ui-overlay">
        {arranging ? <BuildModeBar /> : <MainHud />}
        <BuildMenu />
        <InventoryPanel />
        <OrdersPanel />
        <TownPanel />
        <ContextualPanel />
        <LoggingPanel />
        <CloudSyncModal />
        <PlayersBoard />
        <PlayingElsewhere />
        <SettingsModal />
        <LevelUpModal levelUp={levelUp} onClose={() => setLevelUp(null)} />
        <WelcomeCard />
        <FestivalModal kind={festival} onClose={() => setFestival(null)} />
        <OfflineSummaryModal
          summary={offlineSummary}
          onClose={() => setOfflineSummary(null)}
        />
        <StartGate />
      </div>
    </>
  );
}
