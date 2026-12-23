import { Stars } from '@/ui/Stars';
import React from 'react';
import { PORTRAITS } from '@/data/assets/itemIcons';
import { EarlyNote, goodName, Meter, Reward, Slot } from '@/ui/game';
import { ECONOMY } from '@/data/balance/economy';
import { t } from '@/data/localization/strings';
import { contractEarlyLeft, offersFor } from '@/domain/contracts/contracts';
import { getItemCount, specialNeeded } from '@/domain/inventory/inventory';
import { RESIDENTS, residentId } from '@/domain/orders/orders';
import { trustLevel, trustMatters } from '@/domain/trust/trust';
import { formatTime } from '@/shared/formatTime';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon } from '@/ui/theme';
import type { GameCommand } from '@/application/controllers/gameController';

/** Each neighbour's trust and the contract they ask or have given (GDD v3 §13.5). */
export function NeighboursSection(): React.ReactElement | null {
  const { snapshot, locale, dispatch, setLastError } = useGameStore();
  if (!snapshot || !dispatch) return null;
  if (!trustMatters(snapshot)) {
    return (
      <div className="kk-card">
        <span>
          <Icon name="lock" size={14} /> {t(locale, 'neighbours.title')}
        </span>
        <span>Lv {ECONOMY.introducedAtLevel.trust}</span>
      </div>
    );
  }
  const run = (cmd: GameCommand) => {
    const res = dispatch(cmd);
    setLastError(res.ok ? null : (res.error ?? 'UNKNOWN'));
  };
  const offers = offersFor(snapshot);

  return (
    <>
      <h3 className="kk-section">{t(locale, 'neighbours.title')}</h3>
      {RESIDENTS.map((resident) => {
        const id = residentId(resident);
        const points = snapshot.trust[resident] ?? 0;
        const active = snapshot.contracts.find((c) => c.resident === resident);
        const contract = active ?? offers.find((o) => o.resident === resident);
        const max = ECONOMY.trust.maxLevel * ECONOMY.trust.pointsPerLevel;
        return (
          <div key={resident} className="kk-card column" data-testid={`neighbour-${id}`}>
            <div className="kk-who">
              <img className="kk-avatar" src={PORTRAITS[id]} alt="" />
              <span className="kk-grow">
                <strong>{resident}</strong>
                <span className="kk-hearts" role="img" aria-label={`${t(locale, 'trust.label')} ${trustLevel(points)}/${ECONOMY.trust.maxLevel}`}>
                  {' '}
                  {'♥'.repeat(trustLevel(points))}
                  {'♡'.repeat(Math.max(0, ECONOMY.trust.maxLevel - trustLevel(points)))}
                </span>
                <Meter value={points >= max ? max : points % ECONOMY.trust.pointsPerLevel} max={points >= max ? max : ECONOMY.trust.pointsPerLevel} />
              </span>
            </div>
            {contract && (
              <div className="kk-bottom">
                <Slot id={contract.itemId} name={goodName(locale, contract.itemId)} have={active ? contract.delivered : getItemCount(snapshot.inventory, contract.itemId)} need={contract.units} />
                <Reward koin={Math.round(contract.unitPrice * contract.units * ECONOMY.contracts.rewardMultiplier)} />
                <span className="kk-time">
                  <Icon name="timer" size={16} /> {active ? formatTime(active.expiresAt - snapshot.lastSimAt) : `${contract.days} ${t(locale, 'contract.days')}`}
                </span>
                {active ? <EarlyNote ms={contractEarlyLeft(active, snapshot.lastSimAt)} /> : null}
                {active ? (
                  <button
                    type="button"
                    className="kk-btn leaf"
                    data-testid={`btn-deliver-${id}`}
                    disabled={getItemCount(snapshot.inventory, contract.itemId) === 0}
                    onClick={() => run({ type: 'DELIVER_CONTRACT', id: contract.id, quantity: contract.units })}
                  >
                    {t(locale, 'contract.deliver')}
                    <Stars
                      n={specialNeeded(snapshot.inventory, contract.itemId, Math.min(contract.units - contract.delivered, getItemCount(snapshot.inventory, contract.itemId)))}
                      locale={locale}
                    />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="kk-btn"
                    data-testid={`btn-contract-${id}`}
                    disabled={snapshot.contracts.length >= ECONOMY.contracts.maxActive}
                    onClick={() => run({ type: 'ACCEPT_CONTRACT', id: contract.id })}
                  >
                    {t(locale, 'contract.accept')}
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}
