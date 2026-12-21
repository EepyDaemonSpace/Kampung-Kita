import React from 'react';
import { ECONOMY } from '@/data/balance/economy';
import { t } from '@/data/localization/strings';
import { loginDue, loginReward } from '@/domain/daily/login';
import { flamesOn } from '@/domain/daily/streak';
import { chestReady, taskReward, weeklyReady, type DailyTask } from '@/domain/tugas/tugas';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon } from '@/ui/theme';
import { Glyph, Meter, Reward } from '@/ui/game';
import harvestArt from '@/assets/gen/icon_rice.webp';
import ordersArt from '@/assets/gen/veh_ojek.webp';
import goodsArt from '@/assets/gen/icon_prepared_meal.webp';
import animalsArt from '@/assets/gen/icon_eggs.webp';
import wagonsArt from '@/assets/gen/veh_kereta.webp';
import expressArt from '@/assets/gen/hud_timer.webp';
import chestArt from '@/assets/gen/hud_upgrade.webp';

const KIND_ART: Record<DailyTask['kind'], string> = { harvest: harvestArt, orders: ordersArt, goods: goodsArt, animals: animalsArt, wagons: wagonsArt, express: expressArt };
import type { GameCommand } from '@/application/controllers/gameController';

/** The login gift, the day's and week's missions and the streak (GDD v4 §4.5). */
export function MissionsSection(): React.ReactElement | null {
  const { snapshot, locale, dispatch, setLastError } = useGameStore();
  if (!snapshot || !dispatch) return null;
  const run = (cmd: GameCommand) => {
    const res = dispatch(cmd);
    setLastError(res.ok ? null : (res.error ?? 'UNKNOWN'));
  };
  const { level, tasks, weekly, login } = snapshot;
  const due = loginDue(snapshot);
  // the ladder shows the seven days around the next gift
  const today = (login.step % 7) + 1;
  const gift = loginReward(login.step + 1, level);
  const flames = flamesOn(snapshot, snapshot.lastSimAt);
  const mission = (task: DailyTask) => (
    <>
      <img src={KIND_ART[task.kind]} alt="" width={40} height={40} style={{ objectFit: 'contain' }} />
      <span className="kk-grow">
        <strong>{t(locale, `task.${task.kind}`)}</strong>
        <Meter value={task.progress} max={task.goal} />
      </span>
    </>
  );

  return (
    <>
      {level >= ECONOMY.login.level && (
        <div className="kk-card column" data-testid="login-gift">
          <strong>{t(locale, 'login.title')}</strong>
          <div className="kk-ladder">
            {[1, 2, 3, 4, 5, 6, 7].map((d) => (
              <span key={d} className={d < today || (d === today && !due) ? 'done' : d === today ? 'today' : undefined}>
                {d < today ? <Icon name="check" size={14} /> : d === 7 ? <Icon name="star" size={14} /> : d}
              </span>
            ))}
          </div>
          <Reward koin={gift.koin} jamu={gift.jamu} kepeng={gift.kepeng} />
          <button type="button" className="kk-btn gold" data-testid="btn-claim-login" disabled={!due} onClick={() => run({ type: 'CLAIM_LOGIN' })}>
            {t(locale, due ? 'mission.claim' : 'login.tomorrow')}
          </button>
        </div>
      )}

      {level < ECONOMY.features.tugas_harian.level ? (
        <div className="kk-card">
          <Icon name="lock" size={14} /> {t(locale, 'feature.tugas_harian')} · Lv {ECONOMY.features.tugas_harian.level}
        </div>
      ) : (
        <>
          <h3 className="kk-section">{t(locale, 'feature.tugas_harian')}</h3>
          {tasks.list.map((task, index) => {
            const reward = taskReward(index, level, snapshot.orderSeed + tasks.day + index);
            const done = task.progress >= task.goal;
            return (
              <div key={task.kind} className="kk-card" data-testid={`task-${index}`}>
                {mission(task)}
                <Reward koin={reward.koin} xp={reward.xp} />
                {task.claimed ? (
                  <Icon name="check" />
                ) : done ? (
                  <button type="button" className="kk-btn gold" data-testid={`btn-claim-task-${index}`} onClick={() => run({ type: 'CLAIM_TASK', index })}>
                    {t(locale, 'mission.claim')}
                  </button>
                ) : (
                  !tasks.swapped && (
                    <button type="button" className="kk-btn icon" data-testid={`btn-swap-task-${index}`} aria-label={t(locale, 'action.swap')} title={t(locale, 'action.swap')} onClick={() => run({ type: 'SWAP_TASK', index })}>
                      <Glyph name="swap" />
                    </button>
                  )
                )}
              </div>
            );
          })}
          <div className="kk-card" data-testid="daily-chest">
            <img src={chestArt} alt="" width={48} height={48} />
            <span className="kk-grow">
              <strong>{t(locale, 'mission.chest')}</strong>
              <Meter value={tasks.list.filter((x) => x.progress >= x.goal).length} max={tasks.list.length} />
              <Reward koin={ECONOMY.tugas.chest.koinPerLevel * level} kepeng={ECONOMY.tugas.chest.kepeng} />
            </span>
            {tasks.chest ? (
              <Icon name="check" />
            ) : (
              <button type="button" className="kk-btn gold" data-testid="btn-claim-chest" disabled={!chestReady(tasks)} onClick={() => run({ type: 'CLAIM_CHEST' })}>
                {t(locale, 'mission.claim')}
              </button>
            )}
          </div>
          <div className="kk-card" data-testid="streak">
            <span className="kk-grow">
              <strong>{t(locale, 'streak.title')}</strong> <span aria-label={`${flames}`}>{'🔥'.repeat(flames)}</span>
            </span>
            <span className="kk-tag good" title={t(locale, 'streak.effect')}>
              <Icon name="star" size={20} /> +{Math.round(flames * ECONOMY.streak.bonusPerFlame * 100)}%
            </span>
          </div>
        </>
      )}

      {weekly.list.length > 0 && (
        <>
          <h3 className="kk-section">{t(locale, 'mission.weekly')}</h3>
          {weekly.list.map((task, index) => (
            <div key={task.kind} className="kk-card" data-testid={`weekly-${index}`}>
              {mission(task)}
              {task.progress >= task.goal && <Icon name="check" />}
            </div>
          ))}
          <button type="button" className="kk-btn gold wide" data-testid="btn-claim-weekly" disabled={!weeklyReady(weekly)} onClick={() => run({ type: 'CLAIM_WEEKLY' })}>
            {weekly.chest ? <Icon name="check" /> : `${t(locale, 'mission.claim')} (${ECONOMY.tugas.weeklyNeeded}/${weekly.list.length})`}
          </button>
        </>
      )}
    </>
  );
}
