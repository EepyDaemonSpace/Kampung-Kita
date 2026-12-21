import React from 'react';
import { PORTRAITS } from '@/data/assets/itemIcons';
import { t } from '@/data/localization/strings';
import { RESIDENTS, residentId } from '@/domain/orders/orders';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon } from '@/ui/theme';

/** The finale: shown once, when the Balai Desa project is finished (GDD v3 §13.4). */
export function FestivalModal({ open, onClose }: { open: boolean; onClose: () => void }): React.ReactElement | null {
  const locale = useGameStore((s) => s.locale);
  if (!open) return null;

  return (
    <section data-testid="festival-modal" className="kk-panel kk-levelup" aria-live="polite">
      <header className="kk-sign">
        <h2>
          <Icon name="star" size={24} /> {t(locale, 'festival.title')}
        </h2>
      </header>
      <div className="kk-body">
        <div className="kk-row">
          {RESIDENTS.map((name) => (
            <img key={name} className="kk-avatar" src={PORTRAITS[residentId(name)]} alt={name} />
          ))}
        </div>
        <p>{t(locale, 'festival.body')}</p>
        <button type="button" className="kk-btn gold" data-testid="btn-festival-close" onClick={onClose}>
          {t(locale, 'action.continue')}
        </button>
      </div>
    </section>
  );
}
