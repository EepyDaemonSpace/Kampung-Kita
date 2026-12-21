import React from 'react';
import { goodName, Reward, Slot, TimeChip } from '@/ui/game';
import { ECONOMY } from '@/data/balance/economy';
import { t } from '@/data/localization/strings';
import { hajatanOpen } from '@/domain/hajatan/hajatan';
import { getItemCount } from '@/domain/inventory/inventory';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon } from '@/ui/theme';
import type { GameCommand } from '@/application/controllers/gameController';

/** The week's feast: accept it, then send its courses before time runs out (GDD v4 §4.4). */
export function HajatanSection(): React.ReactElement | null {
  const { snapshot, locale, dispatch, setLastError } = useGameStore();
  if (!snapshot || !dispatch || !hajatanOpen(snapshot) || !snapshot.hajatan.courses.length) return null;
  const run = (cmd: GameCommand) => {
    const res = dispatch(cmd);
    setLastError(res.ok ? null : (res.error ?? 'UNKNOWN'));
  };
  const { hajatan } = snapshot;
  const running = hajatan.endsAt > snapshot.lastSimAt;
  if (hajatan.chest || (hajatan.endsAt > 0 && !running)) return null;

  return (
    <div className="kk-card column kk-express" data-testid="hajatan">
      <div className="kk-bottom">
        <strong>
          <Icon name="star" size={20} /> {t(locale, 'hajatan.title')}
        </strong>
        {running && <TimeChip ms={hajatan.endsAt - snapshot.lastSimAt} />}
        <Reward kepeng={ECONOMY.hajatan.chestKepeng} jamu={ECONOMY.hajatan.chestJamu} />
      </div>
      {hajatan.courses.map((course, index) => (
        <div key={index} className="kk-bottom">
          <span className="kk-slots">
            {course.lines.map((l) => (
              <Slot key={l.itemId} id={l.itemId} name={goodName(locale, l.itemId)} have={course.done ? l.quantity : getItemCount(snapshot.inventory, l.itemId)} need={l.quantity} small />
            ))}
          </span>
          <Reward koin={course.rewardCurrency} />
          {course.done ? (
            <Icon name="check" size={32} />
          ) : (
            running && (
              <button
                type="button"
                className="kk-btn gold"
                data-testid={`btn-course-${index}`}
                disabled={course.lines.some((l) => getItemCount(snapshot.inventory, l.itemId) < l.quantity)}
                onClick={() => run({ type: 'DELIVER_COURSE', index })}
              >
                {t(locale, 'action.ship')}
              </button>
            )
          )}
        </div>
      ))}
      {!running && (
        <button type="button" className="kk-btn leaf" data-testid="btn-accept-hajatan" onClick={() => run({ type: 'ACCEPT_HAJATAN' })}>
          {t(locale, 'hajatan.accept')} ({ECONOMY.hajatan.hours}h)
        </button>
      )}
    </div>
  );
}
