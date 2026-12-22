import React from 'react';
import { ECONOMY } from '@/data/balance/economy';
import { t } from '@/data/localization/strings';
import { districts } from '@/domain/world/districts';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon } from '@/ui/theme';
import { Meter, Reward } from '@/ui/game';

/** The six districts with their goals, shown above the level road (GDD v4 §4.7). */
export function DistrictsSection(): React.ReactElement | null {
  const { snapshot, locale, dispatch, setLastError } = useGameStore();
  if (!snapshot || !dispatch) return null;

  return (
    <>
      <h3 className="kk-section">{t(locale, 'district.title')}</h3>
      {districts(snapshot).map((d) => {
        const locked = snapshot.level < d.level;
        const reward = ECONOMY.districts[d.id];
        return (
          <div key={d.id} className="kk-card" data-testid={`district-${d.id}`} style={locked ? { opacity: 0.65 } : undefined}>
            <Icon name={locked ? 'lock' : 'buildings'} size={28} />
            <span className="kk-grow" title={t(locale, `district.${d.id}.goal`)}>
              <strong>{t(locale, `district.${d.id}`)}</strong>
              {locked ? (
                <span> · Lv {d.level}</span>
              ) : (
                <>
                  <br />
                  {t(locale, `district.${d.id}.goal`)}
                  <Meter value={d.done} max={d.needed} />
                </>
              )}
              <Reward koin={reward.koin} kepeng={reward.kepeng} />
              <br />
              <span data-testid={`district-perk-${d.id}`}>★ {t(locale, `district.${d.id}.perk`)}</span>
            </span>
            {d.claimed ? (
              <Icon name="check" />
            ) : (
              <button
                type="button"
                className="kk-btn gold"
                data-testid={`btn-district-${d.id}`}
                disabled={locked || d.done < d.needed}
                onClick={() => {
                  const res = dispatch({ type: 'CLAIM_DISTRICT', id: d.id });
                  setLastError(res.ok ? null : (res.error ?? 'UNKNOWN'));
                }}
              >
                {t(locale, 'mission.claim')}
              </button>
            )}
          </div>
        );
      })}
    </>
  );
}
