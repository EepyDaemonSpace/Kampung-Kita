/**
 * The pieces every menu is built from: item slots, reward chips, thick bars and time chips.
 * Pictures and numbers on screen; the words stay as names for screen readers and tooltips.
 */
import React from 'react';
import { ITEM_ICONS } from '@/data/assets/itemIcons';
import { ECONOMY } from '@/data/balance/economy';
import { t, type Locale } from '@/data/localization/strings';
import { formatTime } from '@/shared/formatTime';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon } from '@/ui/theme';

interface SlotProps {
  /** Item or material id; its picture fills the slot. */
  id: string;
  name: string;
  /** With `need`, the badge reads have/need and the slot turns red when short. */
  have?: number;
  need?: number;
  /** A plain amount badge, when nothing is being asked for. */
  qty?: number;
  special?: number;
  /** A short line under the slot, such as where a missing item comes from. */
  note?: React.ReactNode;
  small?: boolean;
}

export function Slot({ id, name, have, need, qty, special, note, small }: SlotProps): React.ReactElement {
  const short = need !== undefined && (have ?? 0) < need;
  const locale = useGameStore((state) => state.locale);
  const amount = need !== undefined ? `${have ?? 0}/${need}` : qty !== undefined ? `×${qty}` : '';
  return (
    <span className={`kk-slot${short ? ' short' : ''}${need !== undefined && !short ? ' full' : ''}${small ? ' small' : ''}`} title={name}>
      <span className="pic" role="img" aria-label={`${name} ${amount}`}>
        {ITEM_ICONS[id] ? <img src={ITEM_ICONS[id]} alt="" /> : <b>{name.slice(0, 3)}</b>}
        {need !== undefined && !short && <i className="tick">✓</i>}
        {/* on a requirement the star means starred goods are about to be spent (GDD §13.7) */}
        {special ? (
          need !== undefined ? (
            <i className="star" data-testid="spends-stars" title={t(locale, 'quality.spends')} aria-label={`${t(locale, 'quality.spends')}: ${special}`}>
              ★
            </i>
          ) : (
            <i className="star">★</i>
          )
        ) : null}
      </span>
      {amount && <b className="amount">{amount}</b>}
      {note && <span className="note">{note}</span>}
    </span>
  );
}

/** The name of an item or a material, whichever table knows it. */
export function goodName(locale: Locale, id: string): string {
  const key = `item.${id}`;
  const name = t(locale, key);
  return name !== key ? name : t(locale, `material.${id}`);
}

/** What an action pays: a picture and a number for each. */
export function Reward({ koin, xp, kepeng, jamu, purse }: { koin?: number; xp?: number; kepeng?: number; jamu?: number; purse?: boolean }): React.ReactElement {
  // a guest earns no Kepeng, so no reward promises it; their purse still shows
  const hidden = useGameStore((s) => s.guest) && !purse;
  return (
    <span className="kk-reward">
      {koin ? (
        <span>
          <Icon name="coin" size={20} />
          {koin}
        </span>
      ) : null}
      {xp ? (
        <span aria-label={`${xp} XP`}>
          <Icon name="star" size={20} />
          {xp}
        </span>
      ) : null}
      {kepeng && !hidden ? (
        <span className="kepeng">
          <Icon name="kepeng" size={20} />
          {kepeng}
        </span>
      ) : null}
      {jamu ? (
        <span>
          <Icon name="jamu" size={20} />
          {jamu}
        </span>
      ) : null}
    </span>
  );
}

/** A thick bar with its number inside. */
export function Meter({ value, max, children }: { value: number; max: number; children?: React.ReactNode }): React.ReactElement {
  return (
    <span className="kk-meter2">
      <i style={{ width: `${Math.min(100, Math.max(0, (value / Math.max(1, max)) * 100))}%` }} />
      <b>{children ?? `${value}/${max}`}</b>
    </span>
  );
}

/** The early bonus on a trip or a contract and the time left to earn it; nothing once the window has closed. */
export function EarlyNote({ ms }: { ms: number }): React.ReactElement | null {
  const locale = useGameStore((state) => state.locale);
  if (ms <= 0) return null;
  return (
    <span className="kk-tag good" data-testid="early-note" title={t(locale, 'early.hint')}>
      <Icon name="timer" size={16} /> {t(locale, 'early.note')} +{Math.round(ECONOMY.early.bonus * 100)}% · {formatTime(ms)}
    </span>
  );
}

export function TimeChip({ ms }: { ms: number }): React.ReactElement {
  return (
    <span className="kk-time">
      <Icon name="timer" size={18} />
      {formatTime(Math.max(0, ms))}
    </span>
  );
}

const PATHS = {
  rotate: 'M20 12a8 8 0 1 1-2.6-5.9M20 3v5h-5',
  move: 'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  swap: 'M4 8h13l-3-4M20 16H7l3 4',
} as const;

/** Line glyphs for actions the painted icon set has no picture for. */
export function Glyph({ name, size = 24 }: { name: keyof typeof PATHS; size?: number }): React.ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
