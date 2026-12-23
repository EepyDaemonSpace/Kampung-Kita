import React from 'react';
import { t } from '@/data/localization/strings';
import { buildingFunction } from '@/domain/town/functions';
import { useGameStore } from '@/ui/stores/useGameStore';
import type { PlacedBuilding } from '@/domain/world/types';
import { Icon } from '@/ui/theme';

/** What a building is for, in words and live numbers, with a way to the panel where its work is done (GDD v4 §8). */
export function FunctionCard({ building }: { building: PlacedBuilding }): React.ReactElement | null {
  const { snapshot, locale, toggleOrders, toggleInventory } = useGameStore();
  const fn = snapshot ? buildingFunction(snapshot, building) : null;
  if (!fn) return null;
  return (
    <div className="kk-card column kk-function" data-testid="function-card">
      <strong>{t(locale, 'fn.title')}</strong>
      <span>{t(locale, `fn.${fn.group}`)}</span>
      {fn.facts.length > 0 && (
        <ul className="kk-facts">
          {fn.facts.map((fact) => (
            <li key={fact.labelKey}>
              <span>{t(locale, fact.labelKey)}</span>
              {fact.value && <b>{fact.value}</b>}
            </li>
          ))}
        </ul>
      )}
      {fn.action && (
        <button type="button" className="kk-btn gold" data-testid="btn-fn-open" onClick={fn.action === 'orders' ? toggleOrders : toggleInventory}>
          <Icon name={fn.action === 'orders' ? 'orders' : 'inventory'} size={24} /> {t(locale, `fn.open.${fn.action}`)}
        </button>
      )}
    </div>
  );
}
