import { specialNeeded } from '@/domain/inventory/inventory';
import { Stars } from '@/ui/Stars';
import React, { useState } from 'react';
import { goodName, Slot } from '@/ui/game';
import koinArt from '@/assets/gen/hud_coin.webp';
import { ECONOMY } from '@/data/balance/economy';
import { t } from '@/data/localization/strings';
import { onHand, progressOf, remaining, type ContributionKind, type ProjectId } from '@/domain/projects/projects';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon } from '@/ui/theme';

/** The village's Gotong Royong projects, given in parts (GDD v3 §13.4). */
export function ProjectsSection(): React.ReactElement | null {
  const { snapshot, locale, dispatch, setLastError } = useGameStore();
  // the gift waiting for a second tap
  const [asking, setAsking] = useState<string | null>(null);
  if (!snapshot || !dispatch) return null;

  return (
    <>
      <h3 className="kk-section">{t(locale, 'projects.title')}</h3>
      {(Object.keys(ECONOMY.projects) as ProjectId[]).map((id) => {
        const project = ECONOMY.projects[id];
        const given = progressOf(snapshot, id);
        const parts: Array<[ContributionKind, string, number]> = [
          ['koin', '', project.koin],
          ...Object.entries(project.goods as Record<string, number>).map(([item, n]): [ContributionKind, string, number] => ['goods', item, n]),
          ...Object.entries(project.materials as Record<string, number>).map(([item, n]): [ContributionKind, string, number] => ['materials', item, n]),
        ];
        return (
          <div key={id} className="kk-card column" data-testid={`project-${id}`}>
            <strong>
              {given.done && <Icon name="check" size={16} />} {t(locale, `project.${id}`)}
            </strong>
            <span>{t(locale, `project.${id}.effect`)}</span>
            {snapshot.level < project.level ? (
              <span className="kk-need">
                <Icon name="lock" size={14} /> Lv {project.level}
              </span>
            ) : (
              !given.done && (
                <div className="kk-items">
                  {parts.map(([kind, itemId, total]) => {
                    const left = remaining(snapshot, id, kind, itemId);
                    const quantity = Math.min(left, onHand(snapshot, kind, itemId));
                    const name = kind === 'koin' ? t(locale, 'hud.currency') : goodName(locale, itemId);
                    return (
                      <div key={kind + itemId} className="kk-item">
                        {kind === 'koin' ? (
                          <span className="kk-slot" title={name}>
                            <span className="pic">
                              <img src={koinArt} alt={name} />
                            </span>
                            <b className="amount">
                              {total - left}/{total}
                            </b>
                          </span>
                        ) : (
                          <Slot id={itemId} name={name} have={total - left} need={total} />
                        )}
                        {left === 0 ? (
                          <Icon name="check" size={28} />
                        ) : (
                          <button
                            type="button"
                            className={`kk-btn${asking === `${id}-${kind}-${itemId}` ? ' leaf' : ''}`}
                            data-testid={`btn-give-${id}-${itemId || kind}`}
                            aria-label={`${t(locale, 'projects.give')} ${quantity} ${name}`}
                            disabled={quantity <= 0}
                            onClick={() => {
                              // a gift cannot be taken back: the first tap asks, the second gives
                              if (asking !== `${id}-${kind}-${itemId}`) return setAsking(`${id}-${kind}-${itemId}`);
                              setAsking(null);
                              const res = dispatch({ type: 'CONTRIBUTE', projectId: id, kind, itemId, quantity });
                              setLastError(res.ok ? null : (res.error ?? 'UNKNOWN'));
                            }}
                          >
                            {t(locale, asking === `${id}-${kind}-${itemId}` ? 'projects.confirm' : 'projects.give')} {quantity > 0 && quantity}
                            {kind === 'goods' && <Stars n={quantity > 0 ? specialNeeded(snapshot.inventory, itemId, quantity) : 0} locale={locale} />}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )
            )}
          </div>
        );
      })}
    </>
  );
}
