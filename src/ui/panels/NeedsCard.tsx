import React from 'react';
import { SPRITE_MANIFEST } from '@/data/assets/spriteManifest';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import foodArt from '@/assets/gen/icon_prepared_meal.webp';
import { goodName, Meter, Slot } from '@/ui/game';
import { ECONOMY } from '@/data/balance/economy';
import { t } from '@/data/localization/strings';
import { happiness, mood, needScores, taxDue } from '@/domain/town/happiness';
import { power, water } from '@/domain/town/utilities';
import { demand, supply, workersMatter } from '@/domain/town/workers';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon } from '@/ui/theme';
import type { GameCommand } from '@/application/controllers/gameController';

/** How content the town is, what it lacks, its larder, its workers and its tax (GDD v4 §4.2). */
export function NeedsCard(): React.ReactElement | null {
  const { snapshot, locale, dispatch, setLastError } = useGameStore();
  if (!snapshot || !dispatch) return null;
  if (snapshot.level < ECONOMY.needs.foodLevel) {
    return (
      <div className="kk-card">
        <Icon name="lock" size={14} /> {t(locale, 'needs.title')} · Lv {ECONOMY.needs.foodLevel}
      </div>
    );
  }
  const run = (cmd: GameCommand) => {
    const res = dispatch(cmd);
    setLastError(res.ok ? null : (res.error ?? 'UNKNOWN'));
  };
  const value = happiness(snapshot);
  const scores = needScores(snapshot);
  const food = scores[0]?.score ?? 0;
  const tax = taxDue(snapshot);
  // the four largest piles are the natural things to send to the market
  const stock = Object.entries(snapshot.inventory.items)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);

  return (
    <div className="kk-card column" data-testid="needs">
      <strong data-testid="happiness" className="kk-who">
        <Icon name="happiness" size={32} /> {t(locale, `mood.${mood(value)}`)} · {value}
      </strong>
      {scores.map((s) => {
        const label = t(locale, s.need === 'food' ? 'needs.food' : `building.${s.need}`);
        const art = s.need === 'food' ? foodArt : SPRITE_MANIFEST[STARTER_BUILDINGS[s.need]?.assetKey ?? '']?.url;
        const unbuilt = s.need !== 'food' && !snapshot.world.buildings.some((b) => b.definitionId === s.need);
        return (
          <span key={s.need} className="kk-who" title={label}>
            <img src={art} alt={label} width={36} height={36} style={{ objectFit: 'contain' }} />
            <span className={`kk-meter2 kk-grow${s.score < ECONOMY.needs.unhappyBelow ? ' low' : ''}`}>
              <i style={{ width: `${s.score}%` }} />
              <b>{unbuilt ? `${label}: ${t(locale, 'needs.unbuilt')}` : s.score}</b>
            </span>
          </span>
        );
      })}
      <span>{t(locale, 'needs.feed')}</span>
      <span className="kk-slots">
        {stock.length === 0 && t(locale, 'inventory.empty')}
        {stock.map(([id, qty]) => (
          <button
            key={id}
            type="button"
            className="kk-btn"
            data-testid={`btn-feed-town-${id}`}
            aria-label={`${t(locale, 'needs.feed')} ${Math.min(5, qty)} ${goodName(locale, id.replace('*', ''))}`}
            disabled={food >= 100}
            onClick={() => run({ type: 'FEED_TOWN', itemId: id, quantity: Math.min(5, qty) })}
          >
            <Slot id={id.replace('*', '')} name={goodName(locale, id.replace('*', ''))} qty={Math.min(5, qty)} small />
          </button>
        ))}
      </span>
      {workersMatter(snapshot) && (
        <span data-testid="workers">
          <Icon name="population" size={18} /> {t(locale, 'workers.title')}: {demand(snapshot)}/{supply(snapshot)}
        </span>
      )}
      {snapshot.level >= ECONOMY.utilities.level && (
        <span data-testid="power" className={power(snapshot).demand > power(snapshot).supply ? 'kk-need' : undefined}>
          <Icon name="upgrade" size={18} /> {t(locale, 'power.title')}: {power(snapshot).demand}/{power(snapshot).supply}
          {power(snapshot).demand > power(snapshot).supply && ` · ${t(locale, 'power.short')}`}
        </span>
      )}
      {snapshot.level >= ECONOMY.water.level && (
        <span data-testid="water" className={water(snapshot).demand > water(snapshot).supply ? 'kk-need' : undefined}>
          <Icon name="cloud" size={18} /> {t(locale, 'water.title')}: {water(snapshot).demand}/{water(snapshot).supply}
          {water(snapshot).demand > water(snapshot).supply && ` · ${t(locale, 'water.short')}`}
        </span>
      )}
      <button type="button" className="kk-btn gold" data-testid="btn-collect-tax" disabled={tax <= 0} onClick={() => run({ type: 'COLLECT_TAX' })}>
        {t(locale, 'tax.collect')} <Icon name="coin" /> {tax}
      </button>
    </div>
  );
}
