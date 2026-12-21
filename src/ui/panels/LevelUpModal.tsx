import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { ITEM_ICONS } from '@/data/assets/itemIcons';
import { SPRITE_MANIFEST } from '@/data/assets/spriteManifest';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import starArt from '@/assets/gen/hud_star.webp';
import { goodName, Reward, Slot } from '@/ui/game';
import { t } from '@/data/localization/strings';
import { unlockNameKey } from '@/data/localization/unlockNames';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon } from '@/ui/theme';

export interface LevelUp {
  level: number;
  rewardKoin: number;
  materials: Record<string, number>;
  unlocked: string[];
}

export function LevelUpModal({
  levelUp,
  onClose,
}: {
  levelUp: LevelUp | null;
  onClose: () => void;
}): React.ReactElement | null {
  const { locale, busy } = useGameStore(
    useShallow((s) => ({
      locale: s.locale,
      // never cover an open panel: the card shows once the player closes it
      busy: s.buildMenuOpen || s.inventoryOpen || s.ordersOpen || s.townOpen || s.settingsOpen || s.cloudOpen || s.selectedBuildingInstanceId !== null ||
        (s.selectedTile !== null && s.snapshot?.world.unlockedCells[s.selectedTile.y]?.[s.selectedTile.x] === false),
    })),
  );
  if (!levelUp || busy) return null;

  return (
    <section data-testid="level-up-modal" className="kk-panel kk-levelup" aria-live="polite">
      <header className="kk-sign">
        <h2>
          <Icon name="star" size={24} /> {t(locale, 'level.up')}: {levelUp.level}
        </h2>
      </header>
      <div className="kk-body kk-chest">
        <div className="kk-slots" style={{ justifyContent: 'center' }}>
          <Reward koin={levelUp.rewardKoin} />
          {Object.entries(levelUp.materials).map(([id, qty]) => (
            <Slot key={id} id={id} name={goodName(locale, id)} qty={qty} small />
          ))}
        </div>
        <strong style={{ textAlign: 'center' }}>{t(locale, 'level.unlocked')}</strong>
        <div className="kk-slots" style={{ justifyContent: 'center' }}>
          {[...new Set(levelUp.unlocked)].map((id) => {
            const name = t(locale, unlockNameKey(id));
            const art = ITEM_ICONS[id] ?? SPRITE_MANIFEST[STARTER_BUILDINGS[id]?.assetKey ?? '']?.url ?? starArt;
            return (
              <span key={id} className="kk-slot" title={name}>
                <span className="pic">
                  <img src={art} alt="" />
                </span>
                <span className="note" style={{ color: 'inherit' }}>{name}</span>
              </span>
            );
          })}
        </div>
        <button type="button" className="kk-btn gold" data-testid="btn-level-continue" onClick={onClose}>
          {t(locale, 'action.continue')}
        </button>
      </div>
    </section>
  );
}
