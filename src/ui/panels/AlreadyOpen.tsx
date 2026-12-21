import React from 'react';
import { t } from '@/data/localization/strings';
import { useGameStore } from '@/ui/stores/useGameStore';

/** Shown instead of the game when another tab already has it, so the two never share a save. */
export function AlreadyOpen(): React.ReactElement {
  const locale = useGameStore((s) => s.locale);
  return (
    <main className="kk-gate" data-testid="already-open" role="alert">
      <div className="kk-card column">
        <strong>{t(locale, 'tab.open.title')}</strong>
        <p>{t(locale, 'tab.open.body')}</p>
        <button type="button" className="kk-btn leaf" data-testid="btn-reload" onClick={() => location.reload()}>
          {t(locale, 'action.reload')}
        </button>
      </div>
    </main>
  );
}
