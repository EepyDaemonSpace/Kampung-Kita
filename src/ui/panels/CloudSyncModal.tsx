import React, { useEffect, useState } from 'react';
import { cloudAdapter, cloudSync } from '@/app/cloud';
import { t } from '@/data/localization/strings';
import { createSavePayload, type SavePayload } from '@/persistence/migrations/saveSchema';
import { useGameStore } from '@/ui/stores/useGameStore';
import { GoogleIcon, Panel } from '@/ui/theme';

/** The account window: sign in with Google or stay a guest, and settle two towns that differ. */
export function CloudSyncModal(): React.ReactElement | null {
  const { cloudOpen, snapshot, locale, dispatch, toggleCloud } = useGameStore();
  const [view, setView] = useState<'wait' | 'guest' | 'synced' | 'error' | SavePayload>('wait');

  const check = async (keepLocal = false) => {
    // with the server's town real there is nothing to choose between (ADR-0006)
    if (import.meta.env.VITE_SERVER_TOWN === 'on') return setView((await cloudAdapter.getSessionUserId()) ? 'synced' : 'guest');
    const now = useGameStore.getState().snapshot;
    if (!now) return;
    const result = await cloudSync.run(createSavePayload(now, 1, Date.now()), keepLocal);
    if (result.kind === 'conflict' || result.kind === 'download') setView(result.cloud);
    else if (result.kind !== 'off') setView(result.kind);
  };
  useEffect(() => {
    if (cloudOpen) {
      setView('wait');
      void check();
    }
  }, [cloudOpen]);

  if (!cloudOpen || !snapshot || !dispatch) return null;

  const button = (testid: string, key: string, onClick: () => void, gold = false) => (
    <button type="button" className={`kk-btn${gold ? ' gold' : ''}`} data-testid={testid} onClick={onClick}>
      {key === 'cloud.google' && <GoogleIcon />}
      {t(locale, key)}
    </button>
  );

  return (
    <Panel dialog testId="cloud-sync-modal" title={t(locale, 'cloud.title')} onClose={toggleCloud}>
      <div className="kk-body">
        {!cloudAdapter.isConfigured() ? (
          <p>{t(locale, 'cloud.off')}</p>
        ) : typeof view === 'object' ? (
          <>
            <p>{t(locale, 'cloud.choose')}</p>
            {button('btn-keep-local', 'cloud.local', () => void check(true))}
            {button('btn-keep-cloud', 'cloud.online', () => {
              dispatch({ type: 'HYDRATE_STATE', state: view.state });
              void cloudSync.accept(view);
              setView('synced');
            })}
          </>
        ) : view === 'guest' ? (
          <>
            <p>{t(locale, 'cloud.guest')}</p>
            {button('btn-google', 'cloud.google', () => void cloudAdapter.signInWithGoogle().then((r) => r.ok || setView('error')), true)}
          </>
        ) : view === 'wait' ? (
          <p>{t(locale, 'cloud.wait')}</p>
        ) : (
          <>
            <p>{t(locale, view === 'synced' ? 'cloud.synced' : 'cloud.error')}</p>
            {button('btn-signout', 'cloud.signout', () => void cloudAdapter.signOut().then(() => setView('guest')))}
          </>
        )}
      </div>
    </Panel>
  );
}
