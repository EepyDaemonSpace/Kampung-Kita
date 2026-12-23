import React from 'react';
import { ITEM_ICONS } from '@/data/assets/itemIcons';
import { t } from '@/data/localization/strings';
import { unlockNameKey } from '@/data/localization/unlockNames';
import { roadAhead } from '@/domain/progression/road';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon } from '@/ui/theme';
import { SPRITE_MANIFEST } from '@/data/assets/spriteManifest';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import starArt from '@/assets/gen/hud_star.webp';

/** What every coming level opens; the next three stand out (GDD v4 §7). */
export function LevelRoad({ level }: { level: number }): React.ReactElement {
  const locale = useGameStore((s) => s.locale);
  return (
    <>
      {roadAhead(level).map((stop, index) => (
        <div key={stop.level} className="kk-card" data-testid={`road-${stop.level}`} style={index < 3 ? { borderColor: 'var(--gold)' } : { opacity: 0.75 }}>
          <strong className="kk-time">Lv {stop.level}</strong>
          <span className="kk-grow kk-slots">
            {stop.unlocks.map((id) => {
              const name = t(locale, unlockNameKey(id));
              const art = ITEM_ICONS[id] ?? SPRITE_MANIFEST[STARTER_BUILDINGS[id]?.assetKey ?? '']?.url ?? starArt;
              return (
                <span key={id} className="kk-slot small" title={name}>
                  <span className="pic">
                    <img src={art} alt="" />
                  </span>
                  <span className="note" style={{ color: 'inherit' }}>{name}</span>
                </span>
              );
            })}
          </span>
        </div>
      ))}
      {/* no last level: after the final unlock the road simply carries on */}
      <div className="kk-card" data-testid="road-endless" role="note">
        <Icon name="star" size={28} /> {t(locale, 'road.endless')}
      </div>
    </>
  );
}
