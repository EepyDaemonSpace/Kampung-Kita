import { baseId, isSpecial } from '@/domain/inventory/inventory';
import { priceFactor } from '@/domain/market/prices';
import React from 'react';
import lumbungArt from '@/assets/gen/hud_inventory.webp';
import { sellPay } from '@/domain/season/fieldRules';
import { ECONOMY, lumbungNeed } from '@/data/balance/economy';
import { t } from '@/data/localization/strings';
import { getUsedCapacity } from '@/domain/inventory/inventory';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon, Panel } from '@/ui/theme';
import { isBuilt } from '@/domain/town/construction';
import { goodName, Meter, Slot } from '@/ui/game';

export function InventoryPanel(): React.ReactElement | null {
  const { snapshot, inventoryOpen, locale, toggleInventory, dispatch } = useGameStore();
  if (!inventoryOpen || !snapshot) return null;

  const used = getUsedCapacity(snapshot.inventory);
  const { capacity, items } = snapshot.inventory;
  const need = lumbungNeed(capacity);
  const entries = Object.entries(items);
  // storage grows at the lumbung, so one has to stand
  const hasLumbung = snapshot.world.buildings.some((b) => b.definitionId === 'lumbung' && isBuilt(b, snapshot.lastSimAt));
  const surplus = entries
    .filter(([, qty]) => qty > ECONOMY.surplusKeep)
    .reduce((sum, [id, qty]) => sum + sellPay(snapshot, id, qty - ECONOMY.surplusKeep), 0);

  return (
    <Panel testId="inventory-panel" title={`${t(locale, 'hud.inventory')} ${used}/${capacity}`} art={lumbungArt} onClose={toggleInventory}>
      <Meter value={used} max={capacity} />

      {entries.length === 0 && <p>{t(locale, 'inventory.empty')}</p>}
      {surplus > 0 && (
        <button
          type="button"
          className="kk-btn gold wide"
          data-testid="btn-sell-surplus"
          title={t(locale, 'inventory.surplus.hint').replace('{n}', String(ECONOMY.surplusKeep))}
          onClick={() => dispatch?.({ type: 'SELL_SURPLUS' })}
        >
          {t(locale, 'inventory.surplus')} <Icon name="coin" size={22} /> {surplus}
        </button>
      )}
      <div className="kk-items compact">
        {entries.map(([itemId, qty]) => {
          const price = priceFactor(snapshot, baseId(itemId));
          const name = goodName(locale, baseId(itemId)) + (isSpecial(itemId) ? ` ${t(locale, 'quality.special')}` : '');
          return (
            <div key={itemId} className="kk-card kk-item">
              <Slot id={baseId(itemId)} name={name} qty={qty} special={isSpecial(itemId) ? 1 : 0} />
              {/* every card says today's price, so the cards line up: a drop is red, a normal price is plain */}
              <span className={`kk-tag${price < 0.995 ? ' short' : ''}`} data-testid={`price-${itemId}`} title={t(locale, 'price.today')}>
                {price < 0.995 ? '▼ ' : ''}{Math.round(price * 100)}%
              </span>
              <span className="kk-sell">
              {[1, qty].slice(0, qty > 1 ? 2 : 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`kk-btn${n > 1 ? ' gold' : ''}`}
                  data-testid={n === 1 ? `btn-sell-${itemId}` : `btn-sell-all-${itemId}`}
                  aria-label={`${t(locale, n === 1 ? 'action.sell' : 'action.sell_all')} ${name}`}
                  onClick={() => dispatch?.({ type: 'SELL_ITEM', itemId, quantity: n })}
                >
                  ×{n} <Icon name="coin" size={20} />
                  {sellPay(snapshot, itemId, n)}
                </button>
              ))}
              </span>
            </div>
          );
        })}
      </div>

      {/* logging leaves more than a town uses: the spare pile can be sold */}
      {Object.entries(ECONOMY.materialPrices).some(([id]) => (snapshot.materials[id] ?? 0) > 0) && (
        <>
          <h3 className="kk-section">{t(locale, 'materials.title')}</h3>
          <div className="kk-items">
            {Object.entries(ECONOMY.materialPrices).map(([id, price]) => {
              const have = snapshot.materials[id] ?? 0;
              if (!have) return null;
              const lot = Math.min(10, have);
              return (
                <div key={id} className="kk-card kk-item">
                  <Slot id={id} name={goodName(locale, id)} qty={have} />
                  <button
                    type="button"
                    className="kk-btn"
                    data-testid={`btn-sell-material-${id}`}
                    aria-label={`${t(locale, 'action.sell')} ${lot} ${goodName(locale, id)}`}
                    onClick={() => dispatch?.({ type: 'SELL_MATERIAL', materialId: id, quantity: lot })}
                  >
                    ×{lot} <Icon name="coin" size={20} />
                    {price * lot}
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}

      <h3 className="kk-section">{t(locale, 'action.upgrade_barn')}</h3>
      {!hasLumbung && (
        <div className="kk-card" data-testid="barn-needs-lumbung" role="status">
          <Icon name="warning" size={24} /> {t(locale, 'error.NEEDS_LUMBUNG')}
        </div>
      )}
      <div className="kk-card kk-bottom">
        <div className="kk-slots" data-testid="barn-materials">
          {ECONOMY.barn.materials.map((m) => (
            <Slot key={m} id={m} name={goodName(locale, m)} have={snapshot.materials[m] ?? 0} need={need} small />
          ))}
        </div>
        <button
          type="button"
          className="kk-btn gold"
          data-testid="btn-upgrade-lumbung"
          aria-label={`${t(locale, 'action.upgrade_barn')} +${ECONOMY.barn.step}`}
          disabled={!hasLumbung || ECONOMY.barn.materials.some((m) => (snapshot.materials[m] ?? 0) < need)}
          onClick={() => dispatch?.({ type: 'UPGRADE_LUMBUNG' })}
        >
          <Icon name="upgrade" size={28} /> +{ECONOMY.barn.step}
        </button>
      </div>
    </Panel>
  );
}
