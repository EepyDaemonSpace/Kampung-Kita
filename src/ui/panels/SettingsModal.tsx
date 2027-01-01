import React, { useEffect, useState } from 'react';
import { cloudAdapter } from '@/app/cloud';
import { t } from '@/data/localization/strings';
import { soundEngine } from '@/game/audio/soundEngine';
import { useGameStore } from '@/ui/stores/useGameStore';
import { GoogleIcon, Icon, Panel } from '@/ui/theme';

export function SettingsModal(): React.ReactElement | null {
  const { settingsOpen, locale, toggleSettings, toggleLocale, toggleCloud } = useGameStore();

  const [musicVol, setMusicVol] = useState(Math.round(soundEngine.getMusicVolume() * 100));
  const [musicMuted, setMusicMuted] = useState(soundEngine.isMusicMuted());
  const [sfxVol, setSfxVol] = useState(Math.round(soundEngine.getSfxVolume() * 100));
  const [sfxMuted, setSfxMuted] = useState(soundEngine.isSfxMuted());

  const [signedIn, setSignedIn] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
    if (settingsOpen) void cloudAdapter.getSessionUserId().then((id) => setSignedIn(id !== null));
  }, [settingsOpen]);

  if (!settingsOpen) return null;

  // a guest goes straight to Google; without a server set up, the window says why it cannot
  const account = () => (!signedIn && cloudAdapter.isConfigured() ? void cloudAdapter.signInWithGoogle().then((r) => setFailed(!r.ok)) : toggleCloud());

  return (
    <Panel dialog testId="settings-modal" title={t(locale, 'settings.title')} onClose={toggleSettings}>
      <label className="kk-card column">
        <span className="kk-price">
          <Icon name="music" size={24} /> {t(locale, 'settings.music')}: {musicMuted ? t(locale, 'settings.off') : `${musicVol}%`}
        </span>
        <span className="kk-row">
          <input
            className="kk-grow"
            type="range"
            min={0}
            max={100}
            value={musicVol}
            onChange={(e) => {
              const v = Number(e.target.value);
              setMusicVol(v);
              soundEngine.setMusicVolume(v / 100);
            }}
          />
          <button
            type="button"
            className="kk-btn"
            onClick={() => {
              const next = !musicMuted;
              setMusicMuted(next);
              soundEngine.setMusicMuted(next);
            }}
          >
            {t(locale, musicMuted ? 'settings.unmute' : 'settings.mute')}
          </button>
        </span>
      </label>
      <label className="kk-card column">
        <span className="kk-price">
          <Icon name="sound" size={24} /> {t(locale, 'settings.sfx')}: {sfxMuted ? t(locale, 'settings.off') : `${sfxVol}%`}
        </span>
        <span className="kk-row">
          <input
            className="kk-grow"
            type="range"
            min={0}
            max={100}
            value={sfxVol}
            onChange={(e) => {
              const v = Number(e.target.value);
              setSfxVol(v);
              soundEngine.setSfxVolume(v / 100);
            }}
          />
          <button
            type="button"
            className="kk-btn"
            onClick={() => {
              const next = !sfxMuted;
              setSfxMuted(next);
              soundEngine.setSfxMuted(next);
            }}
          >
            {t(locale, sfxMuted ? 'settings.unmute' : 'settings.mute')}
          </button>
        </span>
      </label>
      <button type="button" className="kk-btn" onClick={toggleLocale}>
        <Icon name="language" size={24} /> {t(locale, 'settings.language')}: {locale === 'id' ? 'Bahasa Indonesia' : 'English'}
      </button>
      <button type="button" className="kk-btn" data-testid="btn-settings-cloud" onClick={account}>
        {signedIn ? <Icon name="cloud" size={24} /> : <GoogleIcon />} {t(locale, signedIn ? 'settings.cloud' : 'cloud.google')}
      </button>
      {failed && <span role="alert">{t(locale, 'cloud.error')}</span>}
      <nav className="kk-legal">
        <a data-testid="link-privacy" href="./privacy.html" target="_blank" rel="noopener">
          {t(locale, 'settings.privacy')}
        </a>
        <span aria-hidden="true">·</span>
        <a data-testid="link-terms" href="./terms.html" target="_blank" rel="noopener">
          {t(locale, 'settings.terms')}
        </a>
      </nav>
    </Panel>
  );
}
