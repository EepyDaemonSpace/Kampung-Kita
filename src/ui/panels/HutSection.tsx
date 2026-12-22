import React from 'react';
import { ECONOMY } from '@/data/balance/economy';
import { t } from '@/data/localization/strings';
import { hutSpeed, woodcutters } from '@/domain/forest/logging';
import { canUpgrade, levelAllowed, upgradeCost } from '@/domain/production/upgrade';
import { formatTime } from '@/shared/formatTime';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon } from '@/ui/theme';
import { goodName, Slot } from '@/ui/game';
import type { PlacedBuilding } from '@/domain/world/types';
import type { GameCommand } from '@/application/controllers/gameController';

const F = ECONOMY.forest;
const TOOLS = F.tools as Record<string, { cost: Record<string, number> }>;

/** The woodcutter's hut: what it gives the loggers, its next level, and the tools made there (owner request 2026-12-22). */
export function HutSection({ building, run }: { building: PlacedBuilding; run: (cmd: GameCommand) => void }): React.ReactElement | null {
  const { snapshot, locale } = useGameStore();
  if (!snapshot) return null;
  const faster = Math.round((1 - hutSpeed(snapshot.world, snapshot.lastSimAt)) * 100);
  const allowed = canUpgrade(building) && building.level < levelAllowed(snapshot.level);
  const cost = upgradeCost(building);
  const next = building.level + 1;
  return (
    <>
      <div className="kk-card column" data-testid="hut-effect">
        <span>
          {t(locale, 'hut.effect')} ({woodcutters(snapshot.world, snapshot.extraCrew, snapshot.lastSimAt)})
        </span>
        <span className="kk-tag" data-testid="hut-speed">
          <Icon name="timer" size={16} /> {t(locale, 'hut.faster')} −{faster}% · Lv {building.level}/{ECONOMY.upgrades.maxLevel}
        </span>
      </div>

      {allowed && (
        <div className="kk-card kk-bottom">
          <span className="kk-slots">
            {Object.entries(cost.materials).map(([id, amount]) => (
              <Slot key={id} id={id} name={goodName(locale, id)} have={snapshot.materials[id] ?? 0} need={amount} small />
            ))}
          </span>
          <span className="kk-tag" title={t(locale, 'hut.faster')}>
            −{Math.round(F.hut.fasterPerLevel * 100)}% <Icon name="timer" size={18} />
          </span>
          {F.hut.extraAtLevels.includes(next) && <span className="kk-tag" data-testid="upgrade-logger">+1 {t(locale, 'hut.logger')}</span>}
          <span className="kk-time">
            <Icon name="timer" size={16} /> {formatTime(cost.minutes * 60_000)}
          </span>
          <button type="button" className="kk-btn gold" data-testid="btn-upgrade-hut" onClick={() => run({ type: 'UPGRADE_BUILDING', buildingInstanceId: building.instanceId })}>
            <Icon name="upgrade" size={24} /> Lv {next} · <Icon name="coin" size={20} /> {cost.koin}
          </button>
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
              <div className="kk-bottom">
                <span className="kk-slots">
                  {Object.entries(tool.cost).map(([item, amount]) => (
                    <Slot key={item} id={item} name={goodName(locale, item)} have={snapshot.materials[item] ?? 0} need={amount} small />
                  ))}
                </span>
                <button type="button" className="kk-btn gold" data-testid={`btn-buy-tool-${id}`} onClick={() => run({ type: 'BUY_TOOL', toolId: id })}>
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
