import { ITEM_ICONS } from '@/data/assets/itemIcons';
import { getItemCount } from '@/domain/inventory/inventory';
import { useState } from 'react';
import React, { useEffect } from 'react';
import { weatherAt } from '@/domain/weather/weather';
import { ECONOMY, unlocksAt } from '@/data/balance/economy';
import { happiness, mood, taxDue } from '@/domain/town/happiness';
import { activeEvent } from '@/domain/events/events';
import { formatTime } from '@/shared/formatTime';
import { claimableDistricts, districts } from '@/domain/world/districts';
import { claimable } from '@/domain/daily/claimable';
import { xpToReach } from '@/data/balance/progression';
import { unlockNameKey } from '@/data/localization/unlockNames';
import { t } from '@/data/localization/strings';
import { getUsedCapacity } from '@/domain/inventory/inventory';
import { readyThings, restartable } from '@/domain/town/ready';
import { SPRITE_MANIFEST } from '@/data/assets/spriteManifest';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import { TipsList } from '@/ui/hud/TipsList';
import { useGameStore } from '@/ui/stores/useGameStore';
import { cycleOn, isNight, msUntilChange, townLit } from '@/domain/daylight/cycle';
import { Icon } from '@/ui/theme';


// long enough to read, and to reach for Undo
const ERROR_MS = 4_000;
const UNDO_MS = 6_000;

const WEATHER_ICONS = { cerah: 'sun', berawan: 'cloud', hujan: 'rain', panas: 'hot' } as const;

export function MainHud(): React.ReactElement {
  const {
    snapshot,
    placingBuildingId,
    sowing,
    lastError,
    saveProblem,
    locale,
    buildMenuOpen,
    inventoryOpen,
    ordersOpen,
    townOpen,
    townSection,
    boardOpen,
    villageName,
    toggleBoard,
    toggleBuildMenu,
    toggleInventory,
    toggleOrders,
    toggleTown,
    spot,
    openTown,
    toggleSettings,
    cancelPlacing,
    removedAt,
    setRemovedAt,
    dispatch,
    setLastError,
    goHome,
    news,
    undoKind,
    enterBuild,
  } = useGameStore();
  const [clockOpen, setClockOpen] = useState(false);
  const undoable = removedAt !== null && snapshot !== null && snapshot.lastSimAt - removedAt <= 10_000;
  useEffect(() => {
    if (!lastError) return;
    const timer = window.setTimeout(() => setLastError(null), ERROR_MS);
    return () => window.clearTimeout(timer);
  }, [lastError, setLastError]);
  useEffect(() => {
    if (removedAt === null) return;
    const timer = window.setTimeout(() => setRemovedAt(null), UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [removedAt, setRemovedAt]);

  const level = snapshot?.level ?? 1;
  const xp = snapshot?.xp ?? 0;
  const floor = xpToReach(level);
  const next = xpToReach(level + 1);
  const xpPct = Math.min(100, Math.max(0, Math.round(((xp - floor) / Math.max(1, next - floor)) * 100)));
  const unlock = unlocksAt(level + 1)[0];
  const xpText = `${t(locale, 'hud.level')} ${level}, ${xp} ${t(locale, 'hud.xp')}`;
  const ready = snapshot?.orders.filter((o) =>
    o.lines.every((l) => getItemCount(snapshot.inventory, l.itemId) >= l.quantity),
  ).length;

  const weather = snapshot ? weatherAt(snapshot.lastSimAt) : null;
  const feast = snapshot && snapshot.hajatan.endsAt > snapshot.lastSimAt && !snapshot.hajatan.chest ? snapshot.hajatan.endsAt - snapshot.lastSimAt : null;
  const party = snapshot && snapshot.level >= ECONOMY.events.level ? activeEvent(snapshot.lastSimAt) : null;
  const event =
    feast !== null
      ? { label: `${t(locale, 'hud.feast')} ${formatTime(feast)}`, open: toggleOrders }
      : party
        ? { label: t(locale, `event.${party.id}`), open: () => openTown('tasks') }
        : null;
  const waiting = snapshot ? readyThings(snapshot).length : 0;
  const nextArt = unlock ? (ITEM_ICONS[unlock] ?? SPRITE_MANIFEST[STARTER_BUILDINGS[unlock]?.assetKey ?? '']?.url) : undefined;
  const districtDue = snapshot ? claimableDistricts(snapshot) : 0;
  // the district being worked towards, from a few levels before it opens
  // not while the beginner tips are on: they already say what the first district asks
  const goal = snapshot && snapshot.level >= ECONOMY.districtChipFromLevel ? districts(snapshot).find((d) => !d.claimed && snapshot.level + ECONOMY.districtPreviewLevels >= d.level) : undefined;
  const sunset = snapshot && cycleOn(snapshot) ? { night: isNight(snapshot.lastSimAt), left: msUntilChange(snapshot.lastSimAt) } : null;
  const stored = snapshot ? getUsedCapacity(snapshot.inventory) : 0;
  const restart = snapshot ? restartable(snapshot).length : 0;
  const nearlyFull = snapshot !== null && stored >= snapshot.inventory.capacity * 0.9;
  return (
    <div className="kk-hud">
      <div className="kk-hud-top">
        {/* one status strip: who you are, what is happening, what you hold */}
        <header className="kk-top">
          <button type="button" className="kk-level" data-testid="hud-level" onClick={() => openTown('road')} title={xpText} aria-label={villageName ? `${villageName}. ${xpText}` : xpText}>
            {districtDue > 0 && <span className="kk-badge">!</span>}
            <span className="ring" style={{ '--xp': `${xpPct}%` } as React.CSSProperties}>
              <b>{level}</b>
            </span>
            {villageName && <span className="name" data-testid="hud-village-name">{villageName}</span>}
            {unlock && (
              <span className="next" data-testid="hud-next-unlock" aria-label={`${t(locale, 'level.next')}: ${t(locale, unlockNameKey(unlock))}`}>
                {nextArt ? <img src={nextArt} alt="" /> : <Icon name="star" size={18} />}
              </span>
            )}
          </button>

          {/* the village's conditions: the time of day, the mood, each a round medal on a plaque */}
          <div className="kk-status" role="group" aria-label={t(locale, 'hud.status')}>
            {sunset && (
              <button type="button" className={`kk-plaque${sunset.night ? ' night' : ''}`} data-testid="hud-clock" aria-expanded={clockOpen} onClick={() => setClockOpen(!clockOpen)}
                aria-label={`${t(locale, sunset.night ? 'clock.night' : 'clock.day')} ${formatTime(sunset.left)}`}>
                <span className="medal"><Icon name={sunset.night ? 'moon' : 'sun'} size={30} /></span>
                <span className="plate">{formatTime(sunset.left)}</span>
              </button>
            )}
            {snapshot && snapshot.level >= ECONOMY.needs.foodLevel && (
              <button type="button" className={`kk-plaque ${mood(happiness(snapshot))}`} data-testid="hud-mood" onClick={() => openTown('village')}>
                <span className="medal"><Icon name={`mood_${mood(happiness(snapshot))}`} size={30} /></span>
                <span className="plate">{t(locale, `mood.${mood(happiness(snapshot))}`)}</span>
                {taxDue(snapshot) >= snapshot.population && <span className="kk-badge">!</span>}
              </button>
            )}
          </div>

          {/* outside the strip: on a narrow screen it floats over the map instead of taking a row */}
          {weather && (
            <div className="kk-plaque kk-weather" data-testid="hud-weather" title={t(locale, `weather.effect.${weather}`)}>
              <span className="medal"><Icon name={WEATHER_ICONS[weather]} size={30} /></span>
              <span className="plate">{t(locale, `weather.${weather}`)}</span>
            </div>
          )}

          {/* what the player holds: koin, then Kepeng with the way to the shop */}
          <div className="kk-purses">
            <div className="kk-plaque" data-testid="hud-currency" title={t(locale, 'hud.currency')}>
              <span className="medal"><Icon name="coin" size={30} /></span>
              <span className="plate">{snapshot?.currency ?? 0}</span>
            </div>
            <button type="button" className="kk-plaque" data-testid="hud-kepeng" disabled={level < ECONOMY.store.shopLevel} onClick={() => openTown(import.meta.env.MODE === 'development' ? 'topup' : 'shop')} aria-label={`${t(locale, 'hud.shop')}: ${snapshot?.kepeng ?? 0} ${t(locale, 'shop.kepeng')}`}>
              <span className="medal"><Icon name="kepeng" size={30} /></span>
              <span className="plate">{snapshot?.kepeng ?? 0} <span aria-hidden="true">+</span></span>
            </button>
          </div>

          <button type="button" className="kk-round" data-testid="btn-settings" onClick={toggleSettings} aria-label={t(locale, 'settings.title')}>
            <Icon name="settings" size={28} />
          </button>
        </header>

        {/* what the village is working towards, named, with how far along: tap one to go there */}
        {(goal || event) && (
          <div className="kk-goals" role="group" aria-label={t(locale, 'hud.goals')}>
            {goal && (
              <button
                type="button"
                className={`kk-plaque goal${goal.done >= goal.needed ? ' ready' : ''}`}
                data-testid="hud-district"
                style={{ '--p': `${Math.round((goal.done / Math.max(1, goal.needed)) * 100)}%` } as React.CSSProperties}
                onClick={() => openTown('road')}
                aria-label={`${t(locale, `district.${goal.id}`)}: ${t(locale, `district.${goal.id}.goal`)} ${goal.done}/${goal.needed}`}
              >
                <span className="medal"><Icon name="buildings" size={30} /></span>
                <span className="plate">{t(locale, `district.${goal.id}`)} {goal.done}/{goal.needed}</span>
                {goal.done >= goal.needed && goal.level <= (snapshot?.level ?? 0) && <span className="kk-badge">!</span>}
              </button>
            )}
            {event && (
              <button type="button" className="kk-plaque goal" data-testid="btn-event" onClick={event.open}>
                <span className="medal"><Icon name="timer" size={30} /></span>
                <span className="plate">{event.label}</span>
              </button>
            )}
          </div>
        )}

        {/* what this half of the game day is good for */}
        {sunset && clockOpen && snapshot && (
          <div className="kk-clock-card" data-testid="clock-card">
            <strong>
              <Icon name={sunset.night ? 'moon' : 'sun'} size={28} /> {t(locale, sunset.night ? 'clock.night' : 'clock.day')}
            </strong>
            {sunset.night ? (
              <>
                <span>
                  <img src={ITEM_ICONS.nasi_goreng} alt="" /> {t(locale, 'clock.night.food')}
                </span>
                <span>
                  <img src={ITEM_ICONS.lele} alt="" /> {t(locale, 'clock.night.pond')}
                </span>
                <span>
                  <img src={ITEM_ICONS.padi} alt="" /> {t(locale, 'clock.night.crops')}
                </span>
                <span className={townLit(snapshot) ? 'on' : 'off'}>
                  <Icon name={townLit(snapshot) ? 'check' : 'lock'} size={28} /> {t(locale, 'clock.night.lit')}
                </span>
              </>
            ) : (
              <span>
                <img src={ITEM_ICONS.padi} alt="" /> {t(locale, 'clock.day.crops')}
              </span>
            )}
          </div>
        )}

        <TipsList />
        {/* messages float over the game, under the bar at the top, and close themselves */}
        <div className="kk-toasts">
          {/* stays until a save works: closing the game now would lose progress */}
          {saveProblem && (
            <div role="alert" data-testid="save-problem" className="kk-toast">
              <Icon name="warning" /> {t(locale, `save.problem.${saveProblem}`)}
            </div>
          )}

          {lastError && (
            <div role="alert" data-testid="placement-error" className="kk-toast">
              <Icon name="warning" /> {t(locale, `error.${lastError}`)}
            </div>
          )}

          {news && (
            <div role="status" data-testid="town-news" className="kk-toast">
              <Icon name="star" /> {t(locale, news[0])} {t(locale, news[1])}
            </div>
          )}

          {undoable && !lastError && (
            <div role="status" data-testid="undo-remove" className="kk-toast">
              {t(locale, undoKind === 'layout' ? 'build.saved' : 'removed.toast')}
              <button
                type="button"
                className="kk-btn"
                data-testid="btn-undo-remove"
                onClick={() => {
                  const res = dispatch?.({ type: 'UNDO_REMOVE' });
                  setRemovedAt(null);
                  setLastError(res?.ok ? null : (res?.error ?? null));
                }}
              >
                {t(locale, 'action.undo')}
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="kk-foot">
        <div className="kk-float">
          <span className="kk-actions">
            {restart >= 2 && (
              <button
                type="button"
                className="kk-collect restart"
                data-testid="btn-restart-all"
                onClick={() => {
                  const res = dispatch?.({ type: 'RESTART_ALL', timestampMs: Date.now() });
                  setLastError(res?.ok ? null : (res?.error ?? null));
                }}
              >
                <Icon name="timer" size={28} />
                {t(locale, 'hud.restart')} ({restart})
              </button>
            )}
          {waiting >= 3 && (
            <button
              type="button"
              className="kk-collect"
              data-testid="btn-collect-all"
              onClick={() => {
                const res = dispatch?.({ type: 'COLLECT_ALL' });
                setLastError(res?.ok ? null : (res?.error ?? null));
              }}
            >
              <Icon name="check" size={28} />
              {t(locale, 'hud.collect')} ({waiting})
            </button>
          )}
          </span>
        </div>
        {/* a bar at the bottom on narrow screens, a rail down the left on wide ones */}
        <nav className="kk-dock">
          {/* two menus on phones; on wide screens the wrappers dissolve into one rail */}
          <div className="kk-side">
            <button type="button" className={`gold${spot === 'build' ? ' kk-spot' : ''}`} data-testid="btn-build-menu" aria-expanded={buildMenuOpen} onClick={toggleBuildMenu}>
              <Icon name="build" size={30} />
              <span className="label">{t(locale, 'hud.build')}</span>
            </button>
            {level >= ECONOMY.buildMode.level && (
              <button type="button" data-testid="btn-arrange" onClick={enterBuild}>
                <Icon name="upgrade" size={30} />
                <span className="label">{t(locale, 'build.arrange')}</span>
              </button>
            )}
            <button type="button" className={nearlyFull ? 'full' : undefined} data-testid="btn-inventory" aria-expanded={inventoryOpen} onClick={toggleInventory} aria-label={`${t(locale, 'hud.inventory')} ${stored}/${snapshot?.inventory.capacity ?? 0}`}>
              <Icon name="inventory" size={30} />
              <span className="label">{t(locale, 'hud.inventory')}</span>
              {snapshot && <span className="kk-badge count">{`${stored}/${snapshot.inventory.capacity}`}</span>}
            </button>
            {/* last on the rail; on phones it sits under the left menu */}
            <button type="button" className="kk-home" data-testid="btn-home" onClick={goHome} aria-label={t(locale, 'action.home')} title={t(locale, 'action.home')}>
              <Icon name="buildings" size={28} />
            </button>
          </div>
          <div className="kk-side">
            <button type="button" className={spot === 'orders' ? 'kk-spot' : undefined} data-testid="btn-orders" aria-expanded={ordersOpen} onClick={toggleOrders}>
              <Icon name="orders" size={30} />
              <span className="label">{t(locale, 'hud.orders')}</span>
              {(ready ?? 0) > 0 && <span className="kk-badge">{ready}</span>}
            </button>
            <button type="button" data-testid="btn-town" aria-expanded={townOpen && townSection !== 'tasks'} onClick={toggleTown}>
              <Icon name="guide" size={30} />
              <span className="label">{t(locale, 'hud.village')}</span>
            </button>
            {snapshot && snapshot.level >= ECONOMY.login.level && (
              <button type="button" data-testid="btn-missions" aria-expanded={townOpen && townSection === 'tasks'} onClick={() => openTown('tasks')}>
                <Icon name="check" size={30} />
                <span className="label">{t(locale, 'mission.title')}</span>
                {claimable(snapshot) > 0 && <span className="kk-badge">{claimable(snapshot)}</span>}
              </button>
            )}
            <button type="button" data-testid="btn-leaderboard" aria-expanded={boardOpen} onClick={toggleBoard}>
              <Icon name="crown" size={30} />
              <span className="label">{t(locale, 'board.hud')}</span>
            </button>
          </div>
          {(placingBuildingId || sowing) && (
            <button type="button" className="brick" data-testid="btn-cancel-place" onClick={cancelPlacing}>
              <Icon name="close" size={30} />
              {t(locale, 'hud.cancel')}
            </button>
          )}
        </nav>
      </div>
    </div>
  );
}
