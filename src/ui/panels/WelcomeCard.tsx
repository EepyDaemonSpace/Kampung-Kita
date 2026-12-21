import React, { useState } from 'react';
import { PORTRAITS } from '@/data/assets/itemIcons';
import { t } from '@/data/localization/strings';
import { useGameStore } from '@/ui/stores/useGameStore';

const KEY = 'kk_welcomed';
const seen = (): boolean => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return true;
  }
};

/** Shown once to a town with nothing in it yet: who you are and what comes first. */
export function WelcomeCard(): React.ReactElement | null {
  const { snapshot, locale } = useGameStore();
  const [closed, setClosed] = useState(seen);
  if (closed || !snapshot || snapshot.level > 1 || snapshot.world.buildings.length > 0) return null;

  return (
    <section data-testid="welcome" className="kk-panel kk-levelup">
      <header className="kk-sign">
        <h2>{t(locale, 'welcome.title')}</h2>
      </header>
      <div className="kk-body">
        <div className="kk-row">
          <img className="kk-avatar" src={PORTRAITS.pak_kades} alt="" />
          <span className="kk-grow">{t(locale, 'welcome.body')}</span>
        </div>
        <button
          type="button"
          className="kk-btn leaf wide"
          data-testid="btn-welcome-start"
          onClick={() => {
            try {
              localStorage.setItem(KEY, '1');
            } catch {
              // without storage it simply shows again next visit
            }
            setClosed(true);
          }}
        >
          {t(locale, 'welcome.start')}
        </button>
      </div>
    </section>
  );
}
