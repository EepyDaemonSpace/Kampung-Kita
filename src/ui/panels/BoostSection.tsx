import React, { useState } from 'react';
import { ECONOMY } from '@/data/balance/economy';
import { t } from '@/data/localization/strings';
import { boostOn, boughtToday, pouchKoin, type BoosterId } from '@/domain/store/boosters';
import { formatTime } from '@/shared/formatTime';
import cropArt from '@/assets/gen/icon_rice.webp';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon, type IconName } from '@/ui/theme';
import type { GameCommand } from '@/application/controllers/gameController';

const ART: Record<BoosterId, IconName> = { pupuk: 'upgrade', mesin: 'timer', berkah: 'star', kantong_kecil: 'coin', kantong_sedang: 'coin', kantong_besar: 'coin' };

/** Boosts, koin pouches, a builder and more room, all for Kepeng and all capped (GDD v4 §10.2). */
export function BoostSection(): React.ReactElement | null {
  const { snapshot, locale, dispatch, setLastError } = useGameStore();
  // a purchase waits for a second tap
  const [asking, setAsking] = useState<string | null>(null);
  if (!snapshot || !dispatch) return null;
  const C = ECONOMY.conveniences;
  /** What each boost does, as a picture and a number; the sentence is the card's tooltip. */
  const gain: Partial<Record<BoosterId, React.ReactNode>> = {
    pupuk: (
      <>
        <img src={cropArt} alt="" /> 2×
      </>
    ),
    mesin: (
      <>
        <Icon name="build" size={22} /> +30%
      </>
    ),
    berkah: `XP ×${ECONOMY.boosters.berkah.factor}`,
  };

  const price = (key: string, kepeng: number, cmd: GameCommand) => (
    <button
      type="button"
      className="kk-btn gold"
      data-testid={`btn-boost-${key}`}
      disabled={snapshot.kepeng < kepeng}
      onClick={() => {
        if (asking !== key) return setAsking(key);
        setAsking(null);
        const res = dispatch(cmd);
        setLastError(res.ok ? null : (res.error ?? 'UNKNOWN'));
      }}
    >
      {asking === key && `${t(locale, 'shop.confirm')} `}
      <Icon name="kepeng" size={18} />
      {kepeng}
      <span className="kk-sr"> {t(locale, 'shop.kepeng')}</span>
    </button>
  );
  const card = (key: string, icon: IconName, title: string, detail: string, tag: React.ReactNode, action: React.ReactNode, time?: React.ReactNode) => (
    <div key={key} className="kk-card kk-item" data-testid={`boost-${key}`} title={detail}>
      <Icon name={icon} size={44} />
      <strong>{title}</strong>
      <span className="kk-tag">{tag}</span>
      {time}
      {action}
    </div>
  );

  return (
    <>
      <h3 className="kk-section">{t(locale, 'boost.title')}</h3>
      <div className="kk-items">
        {(Object.keys(ECONOMY.boosters) as BoosterId[]).map((id) => {
          const item = ECONOMY.boosters[id] as { price: number; perDay: number; minutes?: number };
          const left = item.perDay - boughtToday(snapshot, id);
          const running = boostOn(snapshot, id);
          const effect = item.minutes ? `${t(locale, `boost.${id}.effect`)} · ${formatTime(item.minutes * 60_000)}` : `+${pouchKoin(id, snapshot.level)} ${t(locale, 'hud.currency')}`;
          return card(
            id,
            ART[id],
            t(locale, `boost.${id}`),
            effect,
            gain[id] ?? (
              <>
                <Icon name="coin" size={20} /> +{pouchKoin(id, snapshot.level)}
              </>
            ),
            left > 0 ? price(id, item.price, { type: 'BUY_BOOST', id }) : <span>{t(locale, 'shop.tomorrow')}</span>,
            item.minutes ? (
              <span className="kk-time">
                <Icon name="timer" size={16} /> {formatTime(running ? (snapshot.boosts.until[id] ?? 0) - snapshot.lastSimAt : item.minutes * 60_000)}
              </span>
            ) : undefined,
          );
        })}
        {card('builder', 'build', t(locale, 'boost.builder'), t(locale, 'boost.builder.effect'), <><Icon name="build" size={22} /> +1</>, snapshot.boughtBuilder ? <Icon name="check" size={32} /> : price('builder', C.builderPrice, { type: 'BUY_BUILDER' }))}
        {card(
          'storage',
          'inventory',
          t(locale, 'boost.storage'),
          `+${C.storageStep} · ${snapshot.storageBought}/${C.storageMax}`,
          <>
            <Icon name="inventory" size={22} /> +{C.storageStep}
          </>,
          snapshot.storageBought >= C.storageMax ? <Icon name="check" size={32} /> : price('storage', C.storagePrice, { type: 'BUY_STORAGE' }),
        )}
      </div>
    </>
  );
}
