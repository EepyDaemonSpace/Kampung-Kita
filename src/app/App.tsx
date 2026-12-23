import React, { useEffect, useRef, useState } from 'react';
import * as Phaser from 'phaser';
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
import { cloudSync } from '@/app/cloud';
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
import { ContextualPanel } from '@/ui/panels/ContextualPanel';
import { InventoryPanel } from '@/ui/panels/InventoryPanel';
import { LoggingPanel } from '@/ui/panels/LoggingPanel';
import { OfflineSummaryModal } from '@/ui/panels/OfflineSummaryModal';
import { OrdersPanel } from '@/ui/panels/OrdersPanel';
import { TownPanel } from '@/ui/panels/TownPanel';
import { SettingsModal } from '@/ui/panels/SettingsModal';
import { useGameStore } from '@/ui/stores/useGameStore';
import { BuildModeBar } from '@/ui/hud/BuildModeBar';
import { healthyPlay } from '@/app/reminders';
import { hideSplash } from '@/app/splash';
import { readyThings } from '@/domain/town/ready';

export function App(): React.ReactElement {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const [offlineSummary, setOfflineSummary] = useState<SimulationSummary | null>(
    null,
  );

  const arranging = useGameStore((s) => s.build !== null);
  const [levelUp, setLevelUp] = useState<LevelUp | null>(null);
  const [festival, setFestival] = useState<'balai' | 'candi' | 'finale' | null>(null);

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
    const saveManager = new SaveManager(new IndexedDbSaveAdapter());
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
        case 'TRAIN_SENT':
          soundEngine.play('train');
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
      for (const screen of ['buildMenuOpen', 'inventoryOpen', 'ordersOpen', 'townOpen', 'settingsOpen'] as const) {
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
        void saveManager.saveGame(controller.getState());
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
      void saveManager.saveGame(controller.getState(), now);
      if (synced && !useGameStore.getState().cloudOpen) void syncOnline(createSavePayload(controller.getState(), saveManager.getRevision() + 1, now));
    };
    const onlineSaveTimer = window.setInterval(saveEverywhere, 60_000);

    // Hydrate guest save from IndexedDB & apply bounded offline progression
    let disposed = false;
    const saveRead = saveManager.loadGame();
    void saveRead.then((loaded) => {
      if (disposed) return;
      void syncOnline(loaded && createSavePayload(loaded.state, loaded.revision, loaded.savedAt)).finally(() => (synced = true));
      if (!loaded) return;
      const { state: caughtUp, summary } = advanceSimulation(
        loaded.state,
        Date.now(),
      );
      controller.dispatch({ type: 'HYDRATE_STATE', state: caughtUp });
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

    const fallbackSaveTimer = window.setInterval(() => {
      void saveManager.saveGame(controller.getState());
    }, 45_000);

    const onVisibilityChange = () => {
      soundEngine.setHidden(document.visibilityState === 'hidden');
      if (document.visibilityState === 'hidden') {
        saveEverywhere();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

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
        <SettingsModal />
        <LevelUpModal levelUp={levelUp} onClose={() => setLevelUp(null)} />
        <WelcomeCard />
        <FestivalModal kind={festival} onClose={() => setFestival(null)} />
        <OfflineSummaryModal
          summary={offlineSummary}
          onClose={() => setOfflineSummary(null)}
        />
      </div>
    </>
  );
}
