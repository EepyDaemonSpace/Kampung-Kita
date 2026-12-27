import React from 'react';
import { ECONOMY } from '@/data/balance/economy';
import { t } from '@/data/localization/strings';
import { forestGone, HILLS, hillsMs, hutSpeed, woodcutters } from '@/domain/forest/logging';
import { canUpgrade, levelAllowed, upgradeCost } from '@/domain/production/upgrade';
import { formatTime } from '@/shared/formatTime';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon } from '@/ui/theme';
import { goodName, Meter, Slot, TimeChip } from '@/ui/game';
import type { PlacedBuilding } from '@/domain/world/types';
import type { GameCommand } from '@/application/controllers/gameController';

const F = ECONOMY.forest;
const TOOLS = F.tools as Record<string, { cost: Record<string, number> }>;

/** The woodcutter's hut: its crews, trips to the hills, its next level, and the tools made there (owner request 2026-12-22). */
export function HutSection({ building, run }: { building: PlacedBuilding; run: (cmd: GameCommand) => void }): React.ReactElement | null {
  const { snapshot, locale } = useGameStore();
  if (!snapshot) return null;
  const now = Date.now();
  const crews = woodcutters(snapshot.world, snapshot.extraCrew, snapshot.lastSimAt);
  const free = Math.max(0, crews - snapshot.logging.length);
  const faster = Math.round((1 - hutSpeed(snapshot.world, snapshot.lastSimAt)) * 100);
  const affords = (cost: Record<string, number>) => Object.entries(cost).every(([id, n]) => (snapshot.materials[id] ?? 0) >= n);

  const tripMs = hillsMs(snapshot.world, snapshot.lastSimAt);
  const trips = snapshot.logging.filter((j) => j.patch === HILLS).sort((a, b) => a.readyAt - b.readyAt);
  const back = trips.filter((j) => j.readyAt <= now).length;

  const allowed = canUpgrade(building) && building.level < levelAllowed(snapshot.level);
  const cost = upgradeCost(building);
  const next = building.level + 1;
  const canPay = snapshot.currency >= cost.koin && affords(cost.materials);

  return (
    <>
      <div className="kk-card column" data-testid="hut-effect">
        <div className="kk-row">
          <strong className="kk-grow">
            {t(locale, 'hut.crews')}: {free}/{crews} {t(locale, 'hut.free')}
          </strong>
          <span className="kk-tag" data-testid="hut-speed" title={t(locale, 'hut.faster')}>
            <Icon name="timer" size={16} /> {faster ? `−${faster}% · ` : ''}Lv {building.level}/{ECONOMY.upgrades.maxLevel}
          </span>
        </div>
        {/* one mark per crew: filled is out working */}
        <div className="kk-crews" aria-hidden="true">
          {Array.from({ length: crews }, (_, i) => (
            <i key={i} className={i < crews - free ? 'busy' : ''} />
          ))}
        </div>
      </div>

      {forestGone(snapshot.world) && (
        <div className="kk-card column" data-testid="hills">
          <strong>{t(locale, 'hills.title')}</strong>
          <span>{t(locale, 'hills.effect')}</span>
          <span className="kk-slots">
            {Object.entries(F.hills.yields).map(([id, amount]) => (
              <Slot key={id} id={id} name={goodName(locale, id)} qty={amount} />
            ))}
          </span>
          {trips.map((trip, i) => (
            <Meter key={i} value={tripMs - Math.max(0, trip.readyAt - now)} max={tripMs}>
              {trip.readyAt <= now ? t(locale, 'logging.ready') : formatTime(trip.readyAt - now)}
            </Meter>
          ))}
          {back > 0 && (
            <button type="button" className="kk-btn leaf wide" data-testid="btn-haul-hills" onClick={() => run({ type: 'HAUL_GATHERING', timestampMs: Date.now() })}>
              {t(locale, 'hills.haul')} ({back})
            </button>
          )}
          <button type="button" className="kk-btn gold wide" data-testid="btn-start-hills" disabled={free === 0} onClick={() => run({ type: 'START_GATHERING', timestampMs: Date.now() })}>
            {t(locale, 'hills.send')} <TimeChip ms={tripMs} />
          </button>
          {free === 0 && <span className="kk-need">{t(locale, 'error.NO_WOODCUTTER')}</span>}
        </div>
      )}

      {allowed && (
        <div className="kk-card column">
          <strong>
            {t(locale, 'hut.upgrade')} Lv {next}
          </strong>
          <div className="kk-row">
            <span className="kk-good">
              <Icon name="timer" size={16} /> {t(locale, 'hut.faster')} −{Math.round(F.hut.fasterPerLevel * 100)}%
            </span>
            {F.hut.extraAtLevels.includes(next) && (
              <span className="kk-good" data-testid="upgrade-logger">
                +1 {t(locale, 'hut.logger')}
              </span>
            )}
          </div>
          <span className="kk-slots">
            {Object.entries(cost.materials).map(([id, amount]) => (
              <Slot key={id} id={id} name={goodName(locale, id)} have={snapshot.materials[id] ?? 0} need={amount} />
            ))}
          </span>
          <button type="button" className="kk-btn gold wide" data-testid="btn-upgrade-hut" disabled={!canPay} onClick={() => run({ type: 'UPGRADE_BUILDING', buildingInstanceId: building.instanceId })}>
            <Icon name="upgrade" size={24} /> <Icon name="coin" size={20} /> {cost.koin} <TimeChip ms={cost.minutes * 60_000} />
          </button>
          {!canPay && <span className="kk-need">{t(locale, 'hut.short')}</span>}
        </div>
      )}

      <h3 className="kk-section">{t(locale, 'tool.title')}</h3>
      {Object.entries(TOOLS).map(([id, tool]) => {
        const has = snapshot.tools.includes(id);
        return (
          <div key={id} className="kk-card column" data-testid={`tool-${id}`}>
            <strong>
              {has && <Icon name="check" size={16} />} {t(locale, `tool.${id}`)}
            </strong>
            <span>{t(locale, `tool.${id}.effect`)}</span>
            {!has && (
              <div className="kk-row">
                <span className="kk-slots kk-grow">
                  {Object.entries(tool.cost).map(([item, amount]) => (
                    <Slot key={item} id={item} name={goodName(locale, item)} have={snapshot.materials[item] ?? 0} need={amount} small />
                  ))}
                </span>
                <button type="button" className="kk-btn gold" data-testid={`btn-buy-tool-${id}`} disabled={!affords(tool.cost)} onClick={() => run({ type: 'BUY_TOOL', toolId: id })}>
                  {t(locale, 'tool.buy')}
                </button>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}
