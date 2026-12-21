import React from 'react';
import { goodName, Slot } from '@/ui/game';
import { ECONOMY } from '@/data/balance/economy';
import { t } from '@/data/localization/strings';
import { activeEvent, stepKey } from '@/domain/events/events';
import { getItemCount } from '@/domain/inventory/inventory';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon } from '@/ui/theme';
import type { GameCommand } from '@/application/controllers/gameController';

/** Today's village celebration (GDD v3 §19.2). */
export function CelebrationSection(): React.ReactElement | null {
  const { snapshot, locale, dispatch, setLastError } = useGameStore();
  if (!snapshot || !dispatch) return null;
  const run = (cmd: GameCommand) => {
    const res = dispatch(cmd);
    setLastError(res.ok ? null : (res.error ?? 'UNKNOWN'));
  };
  const event = snapshot.level >= ECONOMY.events.level ? activeEvent(snapshot.lastSimAt) : null;
  const reward = (r: { kepeng?: number; jamu?: number; item?: string }) =>
    r.item ? t(locale, `building.${r.item}`) : r.kepeng ? `${r.kepeng} ${t(locale, 'reward.kepeng')}` : `${r.jamu} ${t(locale, 'reward.jamu')}`;

  return (
    <>
      {event && (
        <>
          <h3 className="kk-section">{t(locale, `event.${event.id}`)}</h3>
          {event.steps.map((step, index) => {
            const done = snapshot.eventsDone.includes(stepKey(event, index, snapshot.lastSimAt));
            const needs = Object.entries(step.needs);
            return (
              <div key={index} className="kk-card" data-testid={`event-step-${index}`}>
                <span className="kk-grow kk-slots">
                  {needs.map(([id, qty]) => (
                    <Slot key={id} id={id} name={goodName(locale, id)} have={getItemCount(snapshot.inventory, id)} need={qty} small />
                  ))}
                </span>
                <span className="kk-tag good">
                  <Icon name="star" size={18} /> {reward(step)}
                </span>
                {done ? (
                  <Icon name="check" />
                ) : (
                  <button
                    type="button"
                    className="kk-btn leaf"
                    data-testid={`btn-celebrate-${index}`}
                    disabled={needs.some(([id, qty]) => getItemCount(snapshot.inventory, id) < qty)}
                    onClick={() => run({ type: 'CELEBRATE', step: index })}
                  >
                    {t(locale, 'event.give')}
                  </button>
                )}
              </div>
            );
          })}
        </>
      )}
    </>
  );
}
