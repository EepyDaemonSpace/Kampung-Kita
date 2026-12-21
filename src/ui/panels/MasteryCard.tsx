import React from 'react';
import { ECONOMY } from '@/data/balance/economy';
import { t } from '@/data/localization/strings';
import { masteryLevel, masteryMatters, masteryOf, type Speciality } from '@/domain/production/mastery';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Meter } from '@/ui/game';
import type { GameCommand } from '@/application/controllers/gameController';

/** How practised this kind of workshop is, and the speciality it can take (GDD v3 §13.6). */
export function MasteryCard({ type, run }: { type: string; run: (cmd: GameCommand) => void }): React.ReactElement | null {
  const { snapshot, locale } = useGameStore();
  if (!snapshot || !masteryMatters(snapshot)) return null;
  const { batches, speciality } = masteryOf(snapshot, type);
  const level = masteryLevel(batches);
  const next = ECONOMY.mastery.batchesForLevel[level];

  return (
    <div className="kk-card column" data-testid="mastery">
      <div className="kk-who">
        <span className="kk-hearts" role="img" aria-label={`${t(locale, 'mastery.label')} ${level}/${ECONOMY.mastery.batchesForLevel.length}`} style={{ color: '#b98300' }}>
          {'★'.repeat(level)}
          {'☆'.repeat(Math.max(0, ECONOMY.mastery.batchesForLevel.length - level))}
        </span>
        {next !== undefined && (
          <span className="kk-grow">
            <Meter value={batches} max={next} />
          </span>
        )}
      </div>
      {next !== undefined && <span>{t(locale, `mastery.reward.${level + 1}`)}</span>}
      {level >= 2 && (
        <>
          <div className="kk-row">
            {(Object.keys(ECONOMY.mastery.specialisations) as Speciality[]).map((id) => (
              <button
                key={id}
                type="button"
                className={`kk-btn kk-grow${speciality === id ? ' leaf' : ''}`}
                data-testid={`btn-speciality-${id}`}
                aria-pressed={speciality === id}
                onClick={() => run({ type: 'CHOOSE_SPECIALITY', workshopType: type, speciality: id })}
              >
                {t(locale, `speciality.${id}`)}
              </button>
            ))}
          </div>
          <span>{speciality ? `${t(locale, `speciality.${speciality}.effect`)} · ${t(locale, 'mastery.change')} ${ECONOMY.mastery.respecCost}` : t(locale, 'mastery.pick')}</span>
        </>
      )}
    </div>
  );
}
