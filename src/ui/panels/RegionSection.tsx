import React, { useState } from 'react';
import { EarlyNote, Glyph, goodName, Reward, Slot, TimeChip } from '@/ui/game';
import { earlyLeft } from '@/domain/kereta/kereta';
import truckArt from '@/assets/gen/veh_ojek.webp';
import boatArt from '@/assets/gen/icon_lele.webp';
import { ECONOMY, priceOf } from '@/data/balance/economy';
import { t } from '@/data/localization/strings';
import { getItemCount } from '@/domain/inventory/inventory';
import { rivals, weekOf } from '@/domain/pacu/pacu';
import type { IslandId } from '@/domain/pinisi/pinisi';
import { formatTime } from '@/shared/formatTime';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon } from '@/ui/theme';
import type { GameCommand } from '@/application/controllers/gameController';

/** The market truck, the pinisi and the boat race (GDD v3 §18, §19.3). */
export function RegionSection(): React.ReactElement | null {
  const { snapshot, locale, dispatch, setLastError } = useGameStore();
  // giving a whole stock waits for a second tap
  const [asking, setAsking] = useState<string | null>(null);
  if (!snapshot || !dispatch) return null;
  const run = (cmd: GameCommand) => {
    const res = dispatch(cmd);
    setLastError(res.ok ? null : (res.error ?? 'UNKNOWN'));
  };
  const now = snapshot.lastSimAt;
  const jamu = (kind: 'truck' | 'boat') =>
    snapshot.jamu > 0 && (
      <button type="button" className="kk-btn gold" data-testid={`btn-jamu-${kind}`} onClick={() => run({ type: 'USE_JAMU', target: { kind } })}>
        <Icon name="timer" /> {t(locale, 'action.use_jamu')}
      </button>
    );
  const locked = (name: string, level: number) => (
    <div className="kk-card">
      <span>
        <Icon name="lock" size={14} /> {t(locale, name)}
      </span>
      <span>Lv {level}</span>
    </div>
  );

  const { truck, voyage, race } = snapshot;
  const truckAway = truck?.returnsAt != null ? truck.returnsAt - now : null;
  const loaded = truck?.wagons.filter((w) => w.loaded).length ?? 0;
  const food = Object.keys(snapshot.inventory.items).filter((id) => id.replace('*', '') in ECONOMY.recipes);
  const racing = race && race.week === weekOf(now) ? race.strokes : 0;
  const strongest = rivals(snapshot.orderSeed, weekOf(now));

  return (
    <>
      <h3 className="kk-section">{t(locale, 'feature.truk')}</h3>
      {!truck ? (
        locked('feature.truk', ECONOMY.features.truk.level)
      ) : truckAway !== null ? (
        <div className="kk-card" data-testid="truck-status">
          {truckAway > 0 ? (
            <>
              <span>
                <Icon name="timer" size={14} /> {formatTime(truckAway)}
              </span>
              {jamu('truck')}
            </>
          ) : (
            <button type="button" className="kk-btn leaf" data-testid="btn-unload-truck" onClick={() => run({ type: 'UNLOAD_TRUCK' })}>
              {t(locale, 'action.unload')}
            </button>
          )}
        </div>
      ) : (
        <>
          <img className="kk-vehicle" src={truckArt} alt="" title={t(locale, 'truk.hint').replace('{n}', String(ECONOMY.truk.minToLeave))} />
          <EarlyNote ms={earlyLeft(truck.openedAt, now, ECONOMY.early.truckMinutes)} />
          <div className="kk-items">
            {truck.wagons.map((crate, index) => (
              <div key={index} className="kk-card kk-item">
                <Slot
                  id={crate.itemId}
                  name={goodName(locale, crate.itemId)}
                  have={crate.loaded ? crate.quantity : getItemCount(snapshot.inventory, crate.itemId)}
                  need={crate.quantity}
                />
                {crate.loaded ? (
                  <Icon name="check" size={32} />
                ) : (
                  <>
                    <button
                      type="button"
                      className="kk-btn leaf"
                      data-testid={`btn-load-truck-${index}`}
                      disabled={getItemCount(snapshot.inventory, crate.itemId) < crate.quantity}
                      onClick={() => run({ type: 'LOAD_TRUCK', index })}
                    >
                      {t(locale, 'action.load')}
                    </button>
                    {!truck.swapped && (
                      <button type="button" className="kk-btn" aria-label={t(locale, 'action.swap')} title={t(locale, 'action.swap')} onClick={() => run({ type: 'SWAP_TRUCK', index })}>
                        <Glyph name="swap" />
                      </button>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
          <button
            type="button"
            className="kk-btn gold wide"
            data-testid="btn-send-truck"
            disabled={loaded < ECONOMY.truk.minToLeave}
            onClick={() => run({ type: 'SEND_TRUCK', timestampMs: Date.now() })}
          >
            {t(locale, 'action.send')} ({loaded}/{truck.wagons.length})
          </button>
        </>
      )}

      <h3 className="kk-section">{t(locale, 'pinisi.title')}</h3>
      {voyage && (
        <div className="kk-card" data-testid="voyage-status">
          {voyage.returnsAt > now ? (
            <>
              <span>
                {t(locale, 'pinisi.away')}: {t(locale, `island.${voyage.island}`)} <Icon name="timer" size={14} /> {formatTime(voyage.returnsAt - now)}
              </span>
              {jamu('boat')}
            </>
          ) : (
            <button type="button" className="kk-btn leaf" data-testid="btn-unload-boat" onClick={() => run({ type: 'UNLOAD_BOAT' })}>
              {t(locale, 'pinisi.unload')}
            </button>
          )}
        </div>
      )}
      {!voyage && <EarlyNote ms={earlyLeft(snapshot.boatFreeAt, now, ECONOMY.early.boatMinutes)} />}
      {!voyage &&
        (Object.keys(ECONOMY.islands) as IslandId[]).map((id) => {
          const isle = ECONOMY.islands[id];
          if (snapshot.level < isle.level) return <React.Fragment key={id}>{locked(`island.${id}`, isle.level)}</React.Fragment>;
          const needs = Object.entries(isle.needs as Record<string, number>);
          return (
            <div key={id} className="kk-card column" data-testid={`island-${id}`}>
              <div className="kk-bottom">
                <strong className="kk-who">
                  <img src={boatArt} alt="" width={40} height={40} style={{ objectFit: 'contain' }} /> {t(locale, `island.${id}`)}
                </strong>
                <TimeChip ms={isle.hours * 3_600_000} />
              </div>
              <div className="kk-bottom">
                <span className="kk-slots">
                  {needs.map(([item, qty]) => (
                    <Slot key={item} id={item} name={goodName(locale, item)} have={getItemCount(snapshot.inventory, item)} need={qty} small />
                  ))}
                  <span className="kk-arrow" aria-label={t(locale, 'pinisi.brings')}>➜</span>
                  <Slot id={isle.gives} name={goodName(locale, isle.gives)} qty={isle.qty} small />
                </span>
                <button
                  type="button"
                  className="kk-btn leaf"
                  data-testid={`btn-sail-${id}`}
                  disabled={needs.some(([item, qty]) => getItemCount(snapshot.inventory, item) < qty)}
                  onClick={() => run({ type: 'SAIL', island: id, timestampMs: Date.now() })}
                >
                  {t(locale, 'pinisi.sail')}
                </button>
              </div>
            </div>
          );
        })}

      <h3 className="kk-section">{t(locale, 'feature.pacu_jalur')}</h3>
      {snapshot.level < ECONOMY.features.pacu_jalur.level ? (
        locked('feature.pacu_jalur', ECONOMY.features.pacu_jalur.level)
      ) : (
        <>
          <div className="kk-card column" data-testid="race-status">
            <span>{t(locale, 'pacu.hint')}</span>
            <strong>
              {t(locale, 'pacu.strokes')}: {racing}
            </strong>
            <span>
              {t(locale, 'pacu.rivals')}: {strongest.join(' · ')}
            </span>
            {race?.last && (
              <span className="kk-bottom">
                {t(locale, 'pacu.last')} {race.last.place} <Reward koin={race.last.koin} />
              </span>
            )}
          </div>
          {food.length === 0 && <span>{t(locale, 'pacu.none')}</span>}
          {food.map((id) => {
            const all = snapshot.inventory.items[id];
            return (
              <div key={id} className="kk-card">
                <span className="kk-grow">
                  <Slot id={id.replace('*', '')} name={goodName(locale, id.replace('*', ''))} qty={all} small />
                </span>
                {[1, all].slice(0, all > 1 ? 2 : 1).map((n) => (
                  <button
                    key={n}
                    type="button"
                    className="kk-btn"
                    data-testid={`btn-paddle-${id}-${n}`}
                    onClick={() => {
                      if (n > 1 && asking !== id) return setAsking(id);
                      setAsking(null);
                      run({ type: 'PADDLE', itemId: id, quantity: n });
                    }}
                  >
                    {t(locale, n > 1 && asking === id ? 'projects.confirm' : 'event.give')} {n} (+{priceOf(id.replace('*', '')) * n})
                  </button>
                ))}
              </div>
            );
          })}
        </>
      )}
    </>
  );
}
