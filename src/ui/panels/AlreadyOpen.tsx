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

/** Over the game when another device has taken the account (ADR-0006). Opening it here again takes it back. */
export function PlayingElsewhere(): React.ReactElement | null {
  const { elsewhere, locale } = useGameStore();
  if (!elsewhere) return null;
  return (
    <div className="kk-gate" data-testid="playing-elsewhere" role="alertdialog" aria-modal="true" style={{ position: 'fixed', inset: 0, zIndex: 1000 }}>
      <div className="kk-card column">
        <strong>{t(locale, 'device.other.title')}</strong>
        <p>{t(locale, 'device.other.body')}</p>
        <button type="button" className="kk-btn leaf" data-testid="btn-play-here" autoFocus onClick={() => location.reload()}>
          {t(locale, 'device.other.here')}
        </button>
      </div>
    </div>
  );
}
