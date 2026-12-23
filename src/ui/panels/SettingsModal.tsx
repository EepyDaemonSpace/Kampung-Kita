import { downloadPlaylog } from '@/persistence/playlog';
import React, { useState } from 'react';
import { t } from '@/data/localization/strings';
import { soundEngine } from '@/game/audio/soundEngine';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon, Panel } from '@/ui/theme';

export function SettingsModal(): React.ReactElement | null {
  const { settingsOpen, locale, reducedMotion, toggleSettings, toggleLocale, toggleReducedMotion, toggleCloud, alwaysDay, toggleAlwaysDay, reminders, toggleReminders } =
    useGameStore();

  const [musicVol, setMusicVol] = useState(Math.round(soundEngine.getMusicVolume() * 100));
  const [musicMuted, setMusicMuted] = useState(soundEngine.isMusicMuted());
  const [sfxVol, setSfxVol] = useState(Math.round(soundEngine.getSfxVolume() * 100));
  const [sfxMuted, setSfxMuted] = useState(soundEngine.isSfxMuted());

  if (!settingsOpen) return null;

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
      <button type="button" className="kk-btn" onClick={toggleReducedMotion} aria-pressed={reducedMotion}>
        {t(locale, 'settings.reduced_motion')}: {t(locale, reducedMotion ? 'settings.on' : 'settings.off')}
      </button>
      <button type="button" className="kk-btn" data-testid="btn-always-day" onClick={toggleAlwaysDay} aria-pressed={alwaysDay}>
        {t(locale, 'settings.always_day')}: {t(locale, alwaysDay ? 'settings.on' : 'settings.off')}
      </button>
      <button type="button" className="kk-btn" data-testid="btn-reminders" onClick={() => void toggleReminders()} aria-pressed={reminders}>
        {t(locale, 'settings.reminders')}: {t(locale, reminders ? 'settings.on' : 'settings.off')}
      </button>
      <button type="button" className="kk-btn" data-testid="btn-playlog" onClick={downloadPlaylog}>
        {t(locale, 'settings.playlog')}
      </button>
      <button type="button" className="kk-btn" data-testid="btn-settings-cloud" onClick={toggleCloud}>
        <Icon name="cloud" size={24} /> {t(locale, 'settings.cloud')}
      </button>
    </Panel>
  );
}
