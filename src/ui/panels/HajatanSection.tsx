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
      </div>
      {/* what the whole feast pays at the end */}
      <div className="kk-bottom">
        <span>{t(locale, 'hajatan.chest')}</span>
        <Reward kepeng={ECONOMY.hajatan.chestKepeng} jamu={ECONOMY.hajatan.chestJamu} />
      </div>
      {/* one card a course: its name and pay on top, the goods in the middle, the button at the foot, always in the same places */}
      {hajatan.courses.map((course, index) => {
        const ready = !course.lines.some((l) => getItemCount(snapshot.inventory, l.itemId) < l.quantity);
        return (
          <div key={index} className={`kk-course${course.done ? ' done' : ''}`} data-testid={`course-${index}`}>
            <div className="kk-course-head">
              <strong>
                {t(locale, 'hajatan.course')} {index + 1}
              </strong>
              <Reward koin={course.rewardCurrency} />
            </div>
            <span className="kk-slots">
              {course.lines.map((l) => (
                <Slot key={l.itemId} id={l.itemId} name={goodName(locale, l.itemId)} have={course.done ? l.quantity : getItemCount(snapshot.inventory, l.itemId)} need={l.quantity} small />
              ))}
            </span>
            {course.done ? (
              <span className="kk-course-done">
                <Icon name="check" size={24} /> {t(locale, 'hajatan.done')}
              </span>
            ) : (
              running && (
                <button
                  type="button"
                  className="kk-btn gold wide"
                  data-testid={`btn-course-${index}`}
                  disabled={!ready}
                  onClick={() => run({ type: 'DELIVER_COURSE', index })}
                >
                  {t(locale, 'action.ship')}
                </button>
              )
            )}
          </div>
        );
      })}
      {!running && (
        <button type="button" className="kk-btn leaf" data-testid="btn-accept-hajatan" onClick={() => run({ type: 'ACCEPT_HAJATAN' })}>
          {t(locale, 'hajatan.accept')} ({ECONOMY.hajatan.hours}h)
        </button>
      )}
    </div>
  );
}
