import React from 'react';
import { ECONOMY } from '@/data/balance/economy';
import { t } from '@/data/localization/strings';
import { canUpgrade, levelAllowed, upgradeCost } from '@/domain/production/upgrade';
import { crew, staffed, workersMatter } from '@/domain/town/workers';
import { formatTime } from '@/shared/formatTime';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon } from '@/ui/theme';
import { goodName, Slot } from '@/ui/game';
import type { PlacedBuilding } from '@/domain/world/types';
import type { GameCommand } from '@/application/controllers/gameController';

/** A production building's hands and its next level (GDD v4 §4.1, §4.2). */
export function CrewSection({ building, run }: { building: PlacedBuilding; run: (cmd: GameCommand) => void }): React.ReactElement | null {
  const { snapshot, locale } = useGameStore();
  const hands = crew(building);
  if (!snapshot || !hands) return null;
  const stopped = snapshot.paused.includes(building.instanceId);
  const working = staffed(snapshot).has(building.instanceId);
  const allowed = canUpgrade(building) && building.level < levelAllowed(snapshot.level);
  const cost = upgradeCost(building);

  return (
    <>
      {workersMatter(snapshot) && (
        <div className="kk-card" data-testid="crew">
          <span className="kk-grow kk-who">
            <span className="kk-tag" title={t(locale, 'workers.title')}>
              <Icon name="population" size={20} /> {hands}
            </span>
            <span className={`kk-tag ${working ? 'good' : 'short'}`} data-testid="crew-state">
              {t(locale, stopped ? 'workers.stopped' : working ? 'workers.running' : 'workers.short')}
            </span>
          </span>
          <button
            type="button"
            className={`kk-btn${stopped ? '' : ' leaf'}`}
            data-testid="btn-toggle-running"
            
            onClick={() => run({ type: 'TOGGLE_RUNNING', buildingInstanceId: building.instanceId })}
          >
            {t(locale, stopped ? 'workers.start' : 'workers.stop')}
          </button>
        </div>
      )}
      {allowed && (
        <div className="kk-card kk-bottom">
          <span className="kk-slots">
            {Object.entries(cost.materials).map(([id, amount]) => (
              <Slot key={id} id={id} name={goodName(locale, id)} have={snapshot.materials[id] ?? 0} need={amount} small />
            ))}
          </span>
          <span className="kk-tag" title={t(locale, 'workshop.ready')}>
            −{Math.round(ECONOMY.upgrades.fasterPerLevel * 100)}% <Icon name="timer" size={18} />
          </span>
          {/* a workshop gains a queue place at some levels */}
          {building.definitionId in ECONOMY.workshops && ECONOMY.upgrades.slotAtLevels.includes(building.level + 1) && (
            <span className="kk-tag" data-testid="upgrade-slot">+1 {t(locale, 'upgrade.slot')}</span>
          )}
          <span className="kk-time">
            <Icon name="timer" size={16} /> {formatTime(cost.minutes * 60_000)}
          </span>
          <button type="button" className="kk-btn gold" data-testid="btn-upgrade-building" onClick={() => run({ type: 'UPGRADE_BUILDING', buildingInstanceId: building.instanceId })}>
            <Icon name="upgrade" size={24} /> Lv {building.level + 1} · <Icon name="coin" size={20} /> {cost.koin}
          </button>
        </div>
      )}
    </>
  );
}
