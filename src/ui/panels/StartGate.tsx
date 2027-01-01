import React, { useEffect, useState } from 'react';
import { cloudAdapter } from '@/app/cloud';
import { gameStarted } from '@/app/engagement';
import { t } from '@/data/localization/strings';
import { readVillageName } from '@/persistence/villageName';
import { useGameStore } from '@/ui/stores/useGameStore';
import { GoogleIcon } from '@/ui/theme';

/**
 * What stands between opening the game and playing it: anyone not signed in with Google picks Google or guest (every
 * visit), and a kampung without a name gets one. There is no way to close it. It comes back during play when the server
 * ends a Google sign-in.
 */
export function StartGate(): React.ReactElement | null {
  const { locale, setVillageName } = useGameStore();
  const [step, setStep] = useState<'wait' | 'choose' | 'name' | 'done'>('wait');
  const [userId, setUserId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [failed, setFailed] = useState(false);

  /** A name already on this device or on the account lets the player straight in. */
  const needName = async (id: string | null) => {
    const local = readVillageName();
    if (!id) return setStep(local ? 'done' : 'name');
    // never hold a named player at the door for the network
    setStep(local ? 'done' : 'wait');
    const online = await cloudAdapter.villageName(id).catch(() => null);
    if (online) setVillageName(online);
    else if (local) void cloudAdapter.setVillageName(id, local);
    if (!local) setStep(online ? 'done' : 'name');
  };

  useEffect(() => {
    void cloudAdapter
      .getSessionUserId()
      .catch(() => null)
      .then((id) => {
        setUserId(id);
        // a build without the online service has no Google to offer
        if (!id && cloudAdapter.isConfigured()) setStep('choose');
        else void needName(id);
      });
  }, []);

  useEffect(
    () =>
      cloudAdapter.onSessionChange(() => {
        if (!cloudAdapter.signInExpired()) return;
        setUserId(null);
        setStep('choose');
      }),
    [],
  );

  useEffect(() => {
    if (step === 'done') gameStarted();
  }, [step]);

  if (step === 'done') return null;

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    const next = name.trim();
    if (next.length < 3) return;
    setVillageName(next);
    if (userId) void cloudAdapter.setVillageName(userId, next);
    setStep('done');
  };

  return (
    <div className="kk-backdrop" style={{ zIndex: 900 }}>
      <section className="kk-panel dialog" data-testid="start-gate">
        <header className="kk-sign">
          <h2>{step === 'name' ? t(locale, 'name.title') : 'Kampung Kita'}</h2>
        </header>
        <div className="kk-body">
          {step === 'wait' ? (
            <p>{t(locale, 'cloud.wait')}</p>
          ) : step === 'choose' ? (
            <div style={{ display: 'grid', gap: 12 }}>
              <p>{t(locale, cloudAdapter.signInExpired() ? 'gate.expired' : 'gate.body')}</p>
              <button type="button" className="kk-btn gold wide" data-testid="btn-gate-google" onClick={() => void cloudAdapter.signInWithGoogle().then((r) => setFailed(!r.ok), () => setFailed(true))}>
                <GoogleIcon />
                {t(locale, 'cloud.google')}
              </button>
              <button type="button" className="kk-btn wide" data-testid="btn-gate-guest" onClick={() => (cloudAdapter.playAsGuest(), void needName(null))}>
                {t(locale, 'gate.guest')}
              </button>
              {failed && <span role="alert">{t(locale, 'cloud.error')}</span>}
            </div>
          ) : (
            <form style={{ display: 'grid', gap: 12 }} onSubmit={save}>
              <label style={{ display: 'grid', gap: 4 }}>
                {t(locale, 'board.name')}
                <input className="kk-input" data-testid="gate-name" autoFocus value={name} minLength={3} maxLength={20} required onChange={(e) => setName(e.target.value)} />
              </label>
              <span>{t(locale, userId ? 'board.hint' : 'name.guest')}</span>
              <strong>{t(locale, 'name.once')}</strong>
              <button type="submit" className="kk-btn leaf wide" data-testid="btn-gate-name" disabled={name.trim().length < 3}>
                {t(locale, 'name.save')}
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
