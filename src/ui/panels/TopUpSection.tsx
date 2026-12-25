import React, { useState } from 'react';
import { ECONOMY } from '@/data/balance/economy';
import { t } from '@/data/localization/strings';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Reward } from '@/ui/game';
import { Icon } from '@/ui/theme';

/**
 * Buying Kepeng (GDD v3 §17.2), apart from the shop that spends it.
 * shortcut: pretend payment, offered on the dev server only; a real one needs a provider and a server (GDD §17.5).
 */
export function TopUpSection(): React.ReactElement | null {
  const { snapshot, locale, dispatch, setLastError } = useGameStore();
  // the pack waiting for a second tap
  const [asking, setAsking] = useState<number | null>(null);
  if (!snapshot || !dispatch) return null;

  return (
    <>
      <div className="kk-card kk-bottom" data-testid="topup-purse">
        <Reward kepeng={snapshot.kepeng} purse />
        <span>{t(locale, 'shop.topup.test')}</span>
      </div>
      {ECONOMY.store.packs.map((pack, i) => (
        <div key={pack.idr} className="kk-card">
          <span className="kk-grow">
            <Icon name="kepeng" size={28} /> {pack.kepeng} {t(locale, 'shop.kepeng')}
          </span>
          <button
            type="button"
            className="kk-btn leaf"
            data-testid={`btn-topup-${i}`}
            onClick={() => {
              if (asking !== i) return setAsking(i);
              setAsking(null);
              const res = dispatch({ type: 'TOP_UP', pack: i });
              setLastError(res.ok ? null : (res.error ?? 'UNKNOWN'));
            }}
          >
            {asking === i && `${t(locale, 'shop.confirm')} `}Rp {pack.idr.toLocaleString('id-ID')}
          </button>
        </div>
      ))}
    </>
  );
}
