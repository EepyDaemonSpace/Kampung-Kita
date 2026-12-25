import React, { useState } from 'react';
import kereta from '@/assets/gen/veh_kereta.webp';
import { SPRITE_MANIFEST } from '@/data/assets/spriteManifest';
import { ECONOMY } from '@/data/balance/economy';
import { t } from '@/data/localization/strings';
import { canWear, jamuBoughtToday, type ItemId, type Wearable } from '@/domain/store/store';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon } from '@/ui/theme';
import { Reward } from '@/ui/game';
import type { GameCommand } from '@/application/controllers/gameController';

const ART: Record<string, string> = { house_bali: 'bldg_house_bali', house_minang: 'bldg_house_minang', house_toraja: 'bldg_house_toraja', shop_penjor: 'deco_penjor', shop_gazebo: 'deco_gazebo' };

/** Looks and small conveniences for Kepeng, which only playing earns (GDD v3 §17). */
export function ShopSection(): React.ReactElement | null {
  const { snapshot, locale, dispatch, setLastError, guest, toggleCloud } = useGameStore();
  // the purchase waiting for a second tap
  const [asking, setAsking] = useState<string | null>(null);
  if (!snapshot || !dispatch) return null;
  const S = ECONOMY.store;

  const run = (cmd: GameCommand) => {
    const res = dispatch(cmd);
    setLastError(res.ok ? null : (res.error ?? 'UNKNOWN'));
  };
  /** A price button: the first tap asks, the second buys. */
  const price = (key: string, kepeng: number, cmd: GameCommand, testId: string) => (
    <button
      type="button"
      className="kk-btn gold"
      data-testid={testId}
      disabled={snapshot.kepeng < kepeng}
      onClick={() => {
        if (asking !== key) return setAsking(key);
        setAsking(null);
        run(cmd);
      }}
    >
      {asking === key && `${t(locale, 'shop.confirm')} `}
      <Icon name="kepeng" size={18} />
      {kepeng}
      <span className="kk-sr"> {t(locale, 'shop.kepeng')}</span>
    </button>
  );
  const crewSold = snapshot.extraCrew;
  const jamuDone = jamuBoughtToday(snapshot) >= S.jamu.perDay;

  return (
    <>
      <div className="kk-card kk-bottom" data-testid="shop-purse" title={t(locale, 'shop.earn')}>
        <Reward kepeng={snapshot.kepeng} purse />
        <span>{t(locale, guest ? 'shop.guest' : 'shop.earn')}</span>
        {guest && (
          <button type="button" className="kk-btn gold" data-testid="btn-shop-signin" onClick={toggleCloud}>
            {t(locale, 'cloud.google')}
          </button>
        )}
      </div>

      <div className="kk-card" data-testid="shop-jamu">
        <Icon name="jamu" size={28} />
        <span className="kk-grow">
          {t(locale, 'shop.jamu')} ({jamuBoughtToday(snapshot)}/{S.jamu.perDay})
        </span>
        {jamuDone ? <span>{t(locale, 'shop.tomorrow')}</span> : price('jamu', S.jamu.price, { type: 'BUY_JAMU' }, 'btn-buy-jamu')}
      </div>
      <div className="kk-card" data-testid="shop-crew">
        <Icon name="build" size={28} />
        <span className="kk-grow">{t(locale, 'shop.crew')}</span>
        {crewSold ? <Icon name="check" /> : price('crew', S.crew.price, { type: 'BUY_CREW' }, 'btn-buy-crew')}
      </div>

      <div className="kk-items">
        {(Object.keys(S.items) as ItemId[]).map((id) => {
          const item = S.items[id] as { kind: 'house' | 'train' | 'deco'; price: number; hue?: number };
          const owned = canWear(snapshot, id);
          const art = ART[id] ? SPRITE_MANIFEST[ART[id]]?.url : kereta;
          const worn = item.kind !== 'deco' && snapshot.worn[item.kind as Wearable] === id;
          return (
            <div key={id} className="kk-card kk-item" data-testid={`shop-${id}`} title={t(locale, `shop.kind.${item.kind}`)}>
              <img className="art" src={art} alt="" style={{ filter: item.hue ? `hue-rotate(${item.hue}deg)` : undefined }} />
              <strong>{t(locale, `shop.item.${id}`)}</strong>
              {!owned ? (
                price(id, item.price, { type: 'BUY_ITEM', id }, `btn-buy-${id}`)
              ) : item.kind === 'deco' ? (
                <Icon name="check" size={32} />
              ) : (
                <button type="button" className={`kk-btn${worn ? ' leaf' : ''}`} data-testid={`btn-wear-${id}`} aria-pressed={worn} onClick={() => run({ type: 'WEAR', kind: item.kind as Wearable, id: worn ? null : id })}>
                  {t(locale, worn ? 'shop.worn' : 'shop.wear')}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
