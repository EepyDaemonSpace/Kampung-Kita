import React from 'react';
import ojek from '@/assets/gen/veh_ojek.webp';
import skipArt from '@/assets/gen/hud_close.webp';
import { HajatanSection } from '@/ui/panels/HajatanSection';
import { orderPay } from '@/domain/season/fieldRules';
import { PORTRAITS } from '@/data/assets/itemIcons';
import { t } from '@/data/localization/strings';
import { getItemCount, specialNeeded } from '@/domain/inventory/inventory';
import { residentId } from '@/domain/orders/orders';
import { ECONOMY } from '@/data/balance/economy';
import { trustLevel, trustMatters } from '@/domain/trust/trust';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon, Panel } from '@/ui/theme';
import { goodName, Reward, Slot, TimeChip } from '@/ui/game';

export function OrdersPanel(): React.ReactElement | null {
  const { snapshot, ordersOpen, locale, dispatch, toggleOrders, setLastError } = useGameStore();
  if (!ordersOpen || !snapshot || !dispatch) return null;

  const enoughFor = (lines: { itemId: string; quantity: number }[]) =>
    lines.every((l) => getItemCount(snapshot.inventory, l.itemId) >= l.quantity);
  const sendable = (order: (typeof snapshot.orders)[number]) => order.availableAt <= snapshot.lastSimAt && enoughFor(order.lines);
  const slots = (lines: { itemId: string; quantity: number }[]) => (
    <div className="kk-slots">
      {lines.map((l) => {
        const have = getItemCount(snapshot.inventory, l.itemId);
        return (
          <Slot
            key={l.itemId}
            id={l.itemId}
            name={goodName(locale, l.itemId)}
            have={have}
            need={l.quantity}
            special={have >= l.quantity ? specialNeeded(snapshot.inventory, l.itemId, l.quantity) : 0}
          />
        );
      })}
    </div>
  );
  const send = (testId: string, ready: boolean, cmd: Parameters<typeof dispatch>[0]) => (
    <button
      type="button"
      className="kk-btn leaf"
      data-testid={testId}
      disabled={!ready}
      onClick={() => {
        const res = dispatch(cmd);
        setLastError(res.ok ? null : (res.error ?? 'UNKNOWN'));
      }}
    >
      <Icon name="orders" size={24} /> {t(locale, 'action.ship')}
    </button>
  );

  return (
    <Panel testId="orders-panel" title={t(locale, 'hud.orders')} art={ojek} onClose={toggleOrders}>
      {!snapshot.world.buildings.some((b) => b.definitionId === 'warung') && (
        <div className="kk-card" data-testid="orders-need-warung" role="status">
          <Icon name="warning" size={28} /> {t(locale, 'error.NEEDS_WARUNG')}
        </div>
      )}
      <HajatanSection />
      {snapshot.express.orders.map((order, index) => (
        <div key={order.id} className="kk-card column kk-express" data-testid={`express-${index}`}>
          <div className="kk-bottom">
            <strong>{t(locale, 'express.title')}</strong>
            <TimeChip ms={order.expiresAt - snapshot.lastSimAt} />
          </div>
          {slots(order.lines)}
          <div className="kk-bottom">
            <Reward koin={order.rewardCurrency} xp={order.rewardXp} />
            {send(`btn-express-${index}`, enoughFor(order.lines), { type: 'FILL_EXPRESS', orderId: order.id })}
          </div>
        </div>
      ))}
      {/* what can be sent now comes first */}
      {[...snapshot.orders].sort((a, b) => Number(sendable(b)) - Number(sendable(a))).map((order, index) => {
        const wait = order.availableAt - snapshot.lastSimAt;
        if (wait > 0) {
          return (
            <div key={order.id} className="kk-card" data-testid={`order-${index}`} aria-label={t(locale, 'order.next_in')}>
              <Icon name="orders" size={32} />
              <TimeChip ms={wait} />
            </div>
          );
        }
        const trust = trustLevel(snapshot.trust[order.resident] ?? 0);
        return (
          <div key={order.id} className="kk-card column" data-testid={`order-${index}`}>
            <div className="kk-who">
              <img className="kk-avatar" src={PORTRAITS[residentId(order.resident)]} alt="" title={t(locale, `resident.${residentId(order.resident)}`)} />
              <span className="kk-grow">
                <strong>{order.resident}</strong>
                {trustMatters(snapshot) && (
                  <span className="kk-hearts" data-testid={`trust-${index}`} role="img" aria-label={`${t(locale, 'trust.label')} ${trust}/${ECONOMY.trust.maxLevel}`}>
                    <br />
                    {'♥'.repeat(trust)}
                    {'♡'.repeat(Math.max(0, ECONOMY.trust.maxLevel - trust))}
                  </span>
                )}
              </span>
              <button
                type="button"
                className="kk-btn icon"
                data-testid={`btn-skip-${index}`}
                aria-label={t(locale, 'order.skip')}
                title={t(locale, 'order.skip')}
                onClick={() => dispatch({ type: 'SKIP_ORDER', orderId: order.id, timestampMs: Date.now() })}
              >
                <img src={skipArt} alt="" width={22} height={22} />
              </button>
            </div>
            {slots(order.lines)}
            <div className="kk-bottom">
              <Reward koin={orderPay(snapshot, order)} xp={order.rewardXp} />
              {send(`btn-fill-${index}`, enoughFor(order.lines), { type: 'COMPLETE_ORDER', orderId: order.id })}
            </div>
          </div>
        );
      })}
    </Panel>
  );
}
