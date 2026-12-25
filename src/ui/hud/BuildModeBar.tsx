/** Build mode's own screen: what is picked, the tools, the store and Done or Cancel (GDD v4 §4.11). */
import React, { useEffect, useState } from 'react';
import { addStep, carryStep, isBareSoil, preview, redo, undo, type LayoutStep } from '@/application/layoutDraft';
import { ECONOMY } from '@/data/balance/economy';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import { t } from '@/data/localization/strings';
import { nearness } from '@/domain/town/bonuses';
import { ownedBuildings } from '@/domain/world/store';
import { landmarkLocked, prestigeLocked } from '@/domain/projects/projects';
import { perkLocked } from '@/domain/world/perks';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon } from '@/ui/theme';

export function BuildModeBar(): React.ReactElement | null {
  const { build, buildPick, buildGroup, soilPick, toggleSoil, buildCursor, setBuildGroup, setBuildCursor, snapshot, locale, dispatch, lastError, setLastError, setBuild, pickInBuild, leaveBuild, setRemovedAt } = useGameStore();
  // selling and replacing each ask once before they happen
  const [asking, setAsking] = useState<'sell' | 'replace' | null>(null);
  // keeping loses nothing, so selling has to be chosen
  const [keepOld, setKeepOld] = useState(true);
  const keys = React.useRef<(e: KeyboardEvent) => void>(() => undefined);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  if (!build || !snapshot) return null;

  const town = preview(snapshot, build);
  const soilOnly = snapshot.level < ECONOMY.buildMode.level;
  const picked = town.world.buildings.find((b) => b.instanceId === buildPick);
  const kept = town.stored.find((s) => s.building.instanceId === buildPick);
  const name = (definitionId: string) => t(locale, STARTER_BUILDINGS[definitionId]?.nameKey ?? definitionId);
  const run = (step: LayoutStep) => {
    const res = addStep(snapshot, build, step);
    setAsking(null);
    setLastError(res.ok ? null : res.error);
    if (res.ok) setBuild(res.draft);
    return res.ok;
  };

  const def = picked && STARTER_BUILDINGS[picked.definitionId];
  const swaps = def
    ? Object.values(STARTER_BUILDINGS).filter(
        (d) =>
          d.id !== def.id &&
          d.category === def.category &&
          d.footprint.width * d.footprint.height === picked.footprint.width * picked.footprint.height &&
          snapshot.level >= d.unlockLevel &&
          (!d.id.startsWith('shop_') || snapshot.owned.includes(d.id)) &&
          !landmarkLocked(snapshot, d.id) && !prestigeLocked(snapshot, d.id) && !perkLocked(snapshot, d.id) &&
          (d.maxCount === undefined || ownedBuildings(town).filter((b) => b.definitionId === d.id).length < d.maxCount),
      )
    : [];

  // what nearness would give with the carried thing where the cursor is
  const carry = buildCursor && carryStep(town, buildPick, buildGroup, buildCursor);
  const tried = carry ? addStep(snapshot, build, carry) : null;
  let hint = '';
  if (tried?.ok) {
    const before = nearness(town.world, town.lastSimAt);
    const after = nearness(preview(snapshot, tried.draft).world, town.lastSimAt);
    hint = (['warungHomes', 'residents', 'watered'] as const)
      .filter((k) => after[k] !== before[k])
      .map((k) => `${after[k] > before[k] ? '+' : ''}${after[k] - before[k]} ${t(locale, `build.near.${k}`)}`)
      .join(', ');
  }

  const sell = (id: string) => {
    if (asking !== 'sell') return setAsking('sell');
    if (run({ type: 'SELL_BUILDING', buildingInstanceId: id })) pickInBuild(null);
  };

  const done = () => {
    const res = build.steps.length ? dispatch?.({ type: 'COMMIT_LAYOUT', steps: build.steps }) : { ok: true };
    if (!res?.ok) return setLastError(res?.error ?? null);
    if (build.steps.length) setRemovedAt(snapshot.lastSimAt, 'layout');
    leaveBuild();
  };

  keys.current = (e) => {
    const key = e.key.toLowerCase();
    const arrow: Record<string, [number, number]> = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
    const at = buildCursor ?? (picked ? { x: picked.originX, y: picked.originY } : { x: 5, y: 5 });
    if (arrow[key]) {
      e.preventDefault();
      setBuildCursor({ x: Math.max(0, Math.min(town.world.width - 1, at.x + arrow[key][0])), y: Math.max(0, Math.min(town.world.height - 1, at.y + arrow[key][1])) });
    } else if (e.ctrlKey && (key === 'z' || key === 'y')) {
      setBuild(key === 'z' ? undo(build) : redo(build));
    } else if (key === 'r' && picked) run({ type: 'ROTATE_BUILDING', buildingInstanceId: picked.instanceId });
    else if (key === 's' && picked) {
      if (run({ type: 'STORE_BUILDING', buildingInstanceId: picked.instanceId })) pickInBuild(null);
    } else if (key === 'delete' && picked) sell(picked.instanceId);
    else if (key === 'escape') leaveBuild();
    else if (key === 'enter' && !(e.target instanceof HTMLButtonElement)) {
      // put down what is carried, or pick up what is under the cursor
      if (carry) {
        if (run(carry) && carry.type !== 'MOVE_GROUP') pickInBuild(null);
      } else {
        const on = town.world.buildings.find((x) => at.x >= x.originX && at.x < x.originX + x.footprint.width && at.y >= x.originY && at.y < x.originY + x.footprint.height);
        if (on && !soilOnly) pickInBuild(on.instanceId);
        else if (buildGroup && !buildGroup.length && isBareSoil(town, at.x, at.y)) toggleSoil([`${at.x},${at.y}`]);
      }
    }
  };

  const tool = (testId: string, key: string, onClick: () => void, disabled = false) => (
    <button type="button" className="kk-btn" data-testid={testId} disabled={disabled} onClick={onClick}>
      {t(locale, key)}
    </button>
  );

  return (
    <div className="kk-hud kk-build-mode" data-testid="build-mode">
      <div className="kk-build-hint">
        <strong>{picked ? name(picked.definitionId) : kept ? name(kept.building.definitionId) : t(locale, 'build.arranging')}</strong>
        <span role={lastError ? 'alert' : 'status'} data-testid="build-reason">
          {lastError
            ? t(locale, `error.${lastError}`)
            : tried && !tried.ok
              ? t(locale, `error.${tried.error}`)
              : t(locale, picked || kept || buildGroup?.length ? 'build.hint.place' : soilPick.length ? 'build.hint.soil' : buildGroup ? 'build.hint.many' : 'build.hint.pick')}
        </span>
        {hint && <span data-testid="build-near">{hint}</span>}
      </div>
      <div className="kk-build-bar">
        {picked && (
          <div className="kk-build-row">
            {tool('btn-turn', 'build.turn', () => run({ type: 'ROTATE_BUILDING', buildingInstanceId: picked.instanceId }))}
            {tool('btn-keep', 'build.keep', () => run({ type: 'STORE_BUILDING', buildingInstanceId: picked.instanceId }) && pickInBuild(null))}
            {swaps.length > 0 && tool('btn-replace', 'build.replace', () => setAsking(asking === 'replace' ? null : 'replace'))}
            {tool('btn-sell', asking === 'sell' ? 'build.sell_sure' : 'build.sell', () => sell(picked.instanceId))}
          </div>
        )}
        {picked && asking === 'replace' && (
          <div className="kk-build-row">
            {[true, false].map((keep) => (
              <button key={String(keep)} type="button" className="kk-btn" aria-pressed={keepOld === keep} data-testid={keep ? 'swap-keep' : 'swap-sell'} onClick={() => setKeepOld(keep)}>
                {t(locale, keep ? 'build.swap_keep' : 'build.swap_sell')}
              </button>
            ))}
          </div>
        )}
        {picked && asking === 'replace' && (
          <div className="kk-build-row">
            {swaps.map((d) => (
              <button
                key={d.id}
                type="button"
                className="kk-btn"
                data-testid={`swap-to-${d.id}`}
                onClick={() => run({ type: 'REPLACE_BUILDING', buildingInstanceId: picked.instanceId, definitionId: d.id, keep: keepOld, timestampMs: snapshot.lastSimAt }) && pickInBuild(null)}
              >
                {name(d.id)} <Icon name="coin" /> {keepOld ? d.cost : Math.max(0, d.cost - Math.floor(STARTER_BUILDINGS[picked.definitionId].cost * ECONOMY.buildMode.tradeIn))}
              </button>
            ))}
          </div>
        )}
        {town.stored.length > 0 && (
          <div className="kk-build-row" data-testid="build-store">
            <span>{t(locale, 'build.store')} {town.stored.length}/{ECONOMY.buildMode.storeSlots}</span>
            {town.stored.map((s) => (
              <button key={s.building.instanceId} type="button" className="kk-btn" aria-pressed={s === kept} data-testid={`stored-${s.building.instanceId}`} onClick={() => pickInBuild(s.building.instanceId)}>
                {name(s.building.definitionId)}
              </button>
            ))}
          </div>
        )}
        {soilPick.length > 0 && (
          <div className="kk-build-row">
            <button
              type="button"
              className="kk-btn leaf"
              data-testid="btn-clear-soil-many"
              onClick={() => {
                const cells = soilPick.map((key) => key.split(',').map(Number)).map(([x, y]) => ({ x, y }));
                if (run({ type: 'CLEAR_SOIL', cells })) setBuildGroup([]);
              }}
            >
              {t(locale, 'soil.fertile.clear')} ({soilPick.length})
            </button>
          </div>
        )}
        <div className="kk-build-row">
          {!soilOnly && (
            <button type="button" className="kk-btn" data-testid="btn-many" aria-pressed={buildGroup !== null} onClick={() => setBuildGroup(buildGroup ? null : [])}>
              {t(locale, 'build.many')}
              {buildGroup?.length ? ` (${buildGroup.length})` : ''}
            </button>
          )}
          {tool('btn-build-undo', 'action.undo', () => setBuild(undo(build)), build.steps.length <= build.fixed)}
          {tool('btn-build-redo', 'build.redo', () => setBuild(redo(build)), build.future.length === 0)}
          {tool('btn-build-cancel', 'hud.cancel', leaveBuild)}
          {tool('btn-build-done', 'build.done', done)}
        </div>
      </div>
    </div>
  );
}
