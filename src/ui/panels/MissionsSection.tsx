import React from 'react';
import { ECONOMY } from '@/data/balance/economy';
import { t } from '@/data/localization/strings';
import { loginDue, loginLadder, msUntilTomorrow } from '@/domain/daily/login';
import { formatTime } from '@/shared/formatTime';
import { flamesOn } from '@/domain/daily/streak';
import { claimableDistricts } from '@/domain/world/districts';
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

/** 1200 as 1.2k, so seven days fit a phone's width. */
const short = (n: number): string => (n >= 1000 ? `${Math.round(n / 100) / 10}k` : String(n));

const KIND_ART: Record<DailyTask['kind'], string> = { harvest: harvestArt, orders: ordersArt, goods: goodsArt, animals: animalsArt, wagons: wagonsArt, express: expressArt };
import type { GameCommand } from '@/application/controllers/gameController';

/** The login gift, the day's and week's missions and the streak (GDD v4 §4.5). */
export function MissionsSection(): React.ReactElement | null {
  const { snapshot, locale, dispatch, setLastError, openTown, guest } = useGameStore();
  if (!snapshot || !dispatch) return null;
  const run = (cmd: GameCommand) => {
    const res = dispatch(cmd);
    setLastError(res.ok ? null : (res.error ?? 'UNKNOWN'));
  };
  const { level, tasks, weekly, login } = snapshot;
  const due = loginDue(snapshot);
  const ladder = loginLadder(snapshot);
  // the gift in front: today's when it waits, else tomorrow's
  const focus = ladder.find((d) => d.state === 'today' || d.state === 'tomorrow')!;
  const big = ladder[6].gift;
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
      {/* the Misi badge counts a finished district goal, so the panel it opens must lead to it */}
      {claimableDistricts(snapshot) > 0 && (
        <button type="button" className="kk-card kk-btn gold" data-testid="district-ready" onClick={() => openTown('road')}>
          <Icon name="buildings" size={28} /> {t(locale, 'district.ready')}
        </button>
      )}
      {/* gifts that did not fit wait here until there is room */}
      {snapshot.rewardBox.jamu > 0 && (
        <div className="kk-card" data-testid="reward-box" role="status">
          <Icon name="jamu" size={28} /> {t(locale, 'box.title')} ×{snapshot.rewardBox.jamu} · {t(locale, 'box.text')}
        </div>
      )}
      {level >= ECONOMY.login.level && (
        <div className="kk-card column kk-login" data-testid="login-gift">
          <div className="kk-login-head">
            <strong>{t(locale, 'login.title')}</strong>
            <span className="kk-week">
              {t(locale, 'login.day')} {focus.day}/7
            </span>
          </div>
          {/* every day with what it pays, so the next gift is known before it can be taken */}
          <div className="kk-gifts" role="list">
            {ladder.map((d) => (
              <div
                key={d.day}
                role="listitem"
                className={`kk-gift ${d.state}${d.day === 7 ? ' big' : ''}`}
                data-testid={`gift-${d.day}`}
                aria-label={`${t(locale, 'login.day')} ${d.day}: ${d.gift.koin} ${t(locale, 'hud.currency')}${d.gift.jamu ? `, ${d.gift.jamu} jamu` : ''}${d.gift.kepeng ? `, ${d.gift.kepeng} ${t(locale, 'shop.kepeng')}` : ''}${d.state === 'done' ? ', ✓' : ''}`}
              >
                {(d.state === 'today' || d.state === 'tomorrow') && <em>{t(locale, d.state === 'today' ? 'login.today' : 'login.next')}</em>}
                <small>{d.day === 7 ? <Icon name="star" size={16} /> : d.day}</small>
                {/* the same rows in every cell, so the seven line up */}
                <span className="pic">{d.state === 'done' ? <Icon name="check" size={32} /> : <Icon name="coin" size={32} />}</span>
                <b className="amount">{short(d.gift.koin)}</b>
                <span className="extras">
                  {d.gift.jamu > 0 && (
                    <span>
                      <Icon name="jamu" size={16} />×{d.gift.jamu}
                    </span>
                  )}
                  {d.gift.kepeng > 0 && !guest && <span className="kepeng"><Icon name="kepeng" size={14} />{d.gift.kepeng}</span>}
                </span>
              </div>
            ))}
          </div>

          {/* the gift in front, big: what is waiting now, or what tomorrow brings and when */}
          <div className="kk-gift-focus" data-testid="login-focus">
            <div className="what">
              <span>{t(locale, due ? 'login.todayIs' : 'login.nextIs')}</span>
              <Reward koin={focus.gift.koin} jamu={focus.gift.jamu} kepeng={focus.gift.kepeng} />
            </div>
            {due ? (
              <button type="button" className="kk-btn gold" data-testid="btn-claim-login" onClick={() => run({ type: 'CLAIM_LOGIN' })}>
                {t(locale, 'mission.claim')}
              </button>
            ) : (
              <span className="kk-countdown" data-testid="login-wait" role="timer">
                <Icon name="timer" size={20} /> {t(locale, 'login.backIn')} {formatTime(msUntilTomorrow(snapshot.lastSimAt))}
              </span>
            )}
          </div>
          {/* the pull of the next prize: the big one at the end of the week */}
          {focus.day === 7 ? (
            <span className="kk-gift-hint">
              <Icon name="star" size={18} /> {t(locale, 'login.bigToday')}
            </span>
          ) : (
            <span className="kk-gift-hint" data-testid="login-big">
              <Icon name="star" size={18} /> {7 - focus.day} {t(locale, 'login.bigIn')}: <Reward koin={big.koin} kepeng={big.kepeng} />
            </span>
          )}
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
              <strong>{t(locale, 'streak.title')}</strong> <span aria-label={`${flames}`}>{Array.from({ length: flames }, (_, i) => <Icon key={i} name="flame" size={22} />)}</span>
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
