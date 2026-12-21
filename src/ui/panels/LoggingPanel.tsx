import React from 'react';
import { goodName, Slot } from '@/ui/game';
import axeArt from '@/assets/gen/hud_build.webp';
import { ECONOMY } from '@/data/balance/economy';
import { t } from '@/data/localization/strings';
import { axeUpgrade, chopMs, patchAt, patchBlocker, patchKey, patchType } from '@/domain/forest/logging';
import { formatTime } from '@/shared/formatTime';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon, Panel } from '@/ui/theme';
import type { GameCommand } from '@/application/controllers/gameController';

/** Shown for a tapped forest patch: what grows there, what chopping it takes, and what it gives. */
export function LoggingPanel(): React.ReactElement | null {
  const { snapshot, selectedTile, selectedBuildingInstanceId, placingBuildingId, locale, dispatch, setSelectedTile, setLastError } =
    useGameStore();
  if (!snapshot || !selectedTile || selectedBuildingInstanceId || placingBuildingId || !dispatch) return null;
  const { x, y } = selectedTile;
  if (snapshot.world.unlockedCells[y]?.[x] !== false) return null;

  const { px, py } = patchAt(x, y);
  const blocker = patchBlocker(snapshot, px, py);
  if (blocker === 'OFF_LAND' || blocker === 'ALREADY_OPEN') return null;

  const type = patchType(snapshot.orderSeed, px, py);
  const patch = ECONOMY.forest.patches[type];
  const job = snapshot.logging.find((j) => j.patch === patchKey(px, py));
  const ready = job !== undefined && job.readyAt <= snapshot.lastSimAt;
  const upgrade = blocker === 'NEEDS_TOOL' ? axeUpgrade(snapshot.axe) : null;
  const run = (cmd: GameCommand) => {
    const res = dispatch(cmd);
    setLastError(res.ok ? null : (res.error ?? 'UNKNOWN'));
    return res.ok;
  };
  const close = () => setSelectedTile(null, null);
  return (
    <Panel testId="logging-panel" title={t(locale, `patch.${type}`)} art={axeArt} onClose={close}>
      <div className="kk-card column" data-testid="patch-status">
        <div className="kk-bottom">
          <span className="kk-tag">{t(locale, `tool.${patch.needs}`)}</span>
          <span className="kk-time">
            <Icon name="timer" size={16} /> {formatTime(job ? Math.max(0, job.readyAt - snapshot.lastSimAt) : chopMs(snapshot, px, py))}
          </span>
        </div>
        <span className="kk-slots" title={t(locale, 'logging.gives')}>
          <span className="kk-arrow" aria-label={t(locale, 'logging.gives')}>➜</span>
          {Object.entries(patch.yields as Record<string, number>).map(([id, amount]) => (
            <Slot key={id} id={id} name={goodName(locale, id)} note={<span style={{ color: 'inherit' }}>{amount < 1 ? '0–1' : `+${amount}`}</span>} small />
          ))}
        </span>
        {ready && <strong>{t(locale, 'logging.ready')}</strong>}
      </div>

      {!job && (
        <button
          type="button"
          className="kk-btn leaf wide"
          data-testid="btn-chop"
          disabled={blocker !== null}
          onClick={() => run({ type: 'START_LOGGING', x, y, timestampMs: Date.now() }) && close()}
        >
          <Icon name="build" size={26} /> {t(locale, 'action.chop')}
        </button>
      )}
      {!job && blocker && (
        <div className="kk-card" role="status">
          <Icon name="warning" /> {t(locale, `error.${blocker}`)}
        </div>
      )}
      {upgrade && (
        <div className="kk-card">
          <span className="kk-slots kk-grow" title={t(locale, 'logging.needs')}>
            {Object.entries(upgrade).map(([id, amount]) => (
              <Slot key={id} id={id} name={goodName(locale, id)} have={snapshot.materials[id] ?? 0} need={amount} small />
            ))}
          </span>
          <button type="button" className="kk-btn gold" data-testid="btn-sharpen" onClick={() => run({ type: 'SHARPEN_AXE' })}>
            {t(locale, 'action.sharpen')}
          </button>
        </div>
      )}
      {job && !ready && snapshot.jamu > 0 && (
        <button type="button" className="kk-btn gold wide" data-testid="btn-jamu-logging" onClick={() => run({ type: 'USE_JAMU', target: { kind: 'logging', x, y } })}>
          <Icon name="timer" /> {t(locale, 'action.use_jamu')} ({snapshot.jamu})
        </button>
      )}
      {ready && (
        <button
          type="button"
          className="kk-btn gold wide"
          data-testid="btn-haul"
          onClick={() => run({ type: 'HAUL_LOGS', x, y, timestampMs: Date.now() }) && close()}
        >
          {t(locale, 'action.haul')}
        </button>
      )}
    </Panel>
  );
}
