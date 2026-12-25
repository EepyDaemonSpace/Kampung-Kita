import React from 'react';
import { t } from '@/data/localization/strings';
import { useGameStore } from '@/ui/stores/useGameStore';

const hud = import.meta.glob<string>('@/assets/gen/hud_*.webp', { eager: true, import: 'default' });

export type IconName =
  | 'account' | 'build' | 'buildings' | 'check' | 'close' | 'cloud' | 'coin' | 'guide'
  | 'crown' | 'dry' | 'flame' | 'happiness' | 'inventory' | 'language' | 'lock' | 'music' | 'orders' | 'pause'
  | 'jamu' | 'mood_fine' | 'mood_happy' | 'mood_unhappy' | 'moon' | 'population' | 'rain' | 'settings' | 'sound'
  | 'kepeng' | 'star' | 'sun' | 'timer' | 'upgrade' | 'warning';

/** Decorative HUD icon: the control around it carries the accessible name. */
export function Icon({ name, size = 20 }: { name: IconName; size?: number }): React.ReactElement {
  const url = Object.entries(hud).find(([path]) => path.endsWith(`/hud_${name}.webp`))?.[1];
  return (
    <img
      src={url}
      alt=""
      width={size}
      height={size}
      style={{ verticalAlign: 'middle', flexShrink: 0 }}
    />
  );
}

interface PanelProps {
  testId: string;
  title: React.ReactNode;
  onClose: () => void;
  /** Rendered between the signboard and the scrolling body. */
  tabs?: React.ReactNode;
  dialog?: boolean;
  /** Picture in the signboard's medallion. */
  art?: string;
  /** Low and wide, to leave the map in sight. */
  compact?: boolean;
  children: React.ReactNode;
}

/** A warung-signboard header over a paper body: every menu and dialog uses it. */
export function Panel({ testId, title, onClose, tabs, dialog, compact, art, children }: PanelProps): React.ReactElement {
  const locale = useGameStore((s) => s.locale);
  const panel = (
    <section data-testid={testId} className={dialog ? 'kk-panel dialog' : compact ? 'kk-panel compact' : 'kk-panel'}>
      <header className="kk-sign">
        {art && <img className="kk-medal" src={art} alt="" />}
        <h2>{title}</h2>
        <button type="button" className="kk-round" onClick={onClose} aria-label={t(locale, 'action.close')}>
          <Icon name="close" size={24} />
        </button>
      </header>
      {tabs}
      <div className="kk-body">{children}</div>
    </section>
  );
  return dialog ? <div className="kk-backdrop">{panel}</div> : panel;
}
