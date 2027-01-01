import React from 'react';
import { t } from '@/data/localization/strings';
import { useGameStore } from '@/ui/stores/useGameStore';

const hud = import.meta.glob<string>('@/assets/gen/hud_*.webp', { eager: true, import: 'default' });

export type IconName =
  | 'account' | 'build' | 'buildings' | 'check' | 'close' | 'cloud' | 'coin' | 'guide' | 'hot'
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

/** Google's "G", in its own colours on white as its sign-in branding asks. */
export function GoogleIcon(): React.ReactElement {
  return (
    <svg viewBox="-10 -10 68 68" width="28" height="28" aria-hidden="true" style={{ flex: 'none', verticalAlign: 'middle', marginRight: 8, background: '#fff', borderRadius: '50%' }}>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
