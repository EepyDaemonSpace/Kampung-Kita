import React from 'react';
import { SPRITE_MANIFEST } from '@/data/assets/spriteManifest';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import { goodName, Slot } from '@/ui/game';
import { ECONOMY } from '@/data/balance/economy';
import { t } from '@/data/localization/strings';
import { needsMet, nextStage, residentsOf } from '@/domain/town/needs';
import { nextCapBuilding, populationCap } from '@/domain/town/town';
import { formatTime } from '@/shared/formatTime';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon } from '@/ui/theme';
import type { PlacedBuilding } from '@/domain/world/types';

/** A house: how many live there, what the next stage needs, and the button that grows it. */
export function HouseSection({ house }: { house: PlacedBuilding }): React.ReactElement | null {
  const { snapshot, locale, dispatch, setLastError } = useGameStore();
  if (!snapshot || !dispatch) return null;
  const met = needsMet(snapshot.world, house, snapshot.lastSimAt) as string[];
  const stage = nextStage(house);
  const price = Object.entries((stage?.cost ?? {}) as Record<string, number>);
  const gain = stage ? stage.extra - ECONOMY.town.stages[house.level - 1].extra : 0;
  const full = snapshot.population + gain > populationCap(snapshot.world.buildings);
  const roomFrom = full ? nextCapBuilding(snapshot.world.buildings, snapshot.level) : undefined;
  const ready = stage && !full && stage.needs.every((n) => met.includes(n)) && price.every(([id, amount]) => (snapshot.materials[id] ?? 0) >= amount);

  return (
    <>
      <div className="kk-card column" data-testid="house-status">
        <strong>
          {t(locale, `house.stage.${ECONOMY.town.stages[house.level - 1].id}`)} <Icon name="population" size={18} /> {residentsOf(house)}
        </strong>
        {stage ? (
          <>
            <span>
              {t(locale, 'house.next')}: {t(locale, `house.stage.${stage.id}`)} (+{gain})
            </span>
            <span className="kk-slots">
              {stage.needs.map((need) => {
                const ok = met.includes(need);
                const art = SPRITE_MANIFEST[STARTER_BUILDINGS[need]?.assetKey ?? '']?.url;
                return (
                  <span key={need} className={`kk-slot${ok ? ' full' : ' short'}`} data-met={ok} title={t(locale, `building.${need}`)}>
                    <span className="pic">
                      {art && <img src={art} alt="" />}
                      {ok && <i className="tick">✓</i>}
                    </span>
                    <span className="note" style={ok ? { color: 'inherit' } : undefined}>{t(locale, `building.${need}`)}</span>
                  </span>
                );
              })}
              {price.map(([id, amount]) => (
                <Slot key={id} id={id} name={goodName(locale, id)} have={snapshot.materials[id] ?? 0} need={amount} />
              ))}
            </span>
            {full && (
              <span className="kk-need" data-testid="house-full">
                <Icon name="warning" size={16} /> {t(locale, 'error.POPULATION_LIMIT')}
                {roomFrom && `: ${t(locale, `building.${roomFrom}`)}`}
              </span>
            )}
          </>
        ) : (
          <span>{t(locale, 'house.best')}</span>
        )}
      </div>
      {stage && (
        <button
          type="button"
          className="kk-btn leaf wide"
          data-testid="btn-upgrade-house"
          disabled={!ready}
          onClick={() => {
            const res = dispatch({ type: 'UPGRADE_HOUSE', buildingInstanceId: house.instanceId, timestampMs: Date.now() });
            setLastError(res.ok ? null : (res.error ?? null));
          }}
        >
          <Icon name="upgrade" size={24} /> {t(locale, 'house.upgrade')} <Icon name="timer" size={18} /> {formatTime(stage.minutes * 60_000)}
        </button>
      )}
    </>
  );
}
