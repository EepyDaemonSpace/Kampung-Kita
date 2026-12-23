import React, { useEffect, useState } from 'react';
import { t } from '@/data/localization/strings';
import { tipsDone, type TipId } from '@/domain/progression/tips';
import { unlockCards } from '@/domain/progression/unlocks';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon } from '@/ui/theme';

const CLOSED_KEY = 'kk_tips_closed';
const SEEN_KEY = 'kk_unlocks_seen';
const readSeen = (): string[] => {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
};
export const readClosed = () => {
  try {
    return localStorage.getItem(CLOSED_KEY) === '1';
  } catch {
    return false;
  }
};

/** Suggestions for a new town. Nothing is locked or highlighted; it folds to one line and closes for good. */
export function TipsList(): React.ReactElement | null {
  const { snapshot, locale } = useGameStore();
  const [closed, setClosed] = useState(readClosed);
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(readSeen);
  const setSpot = useGameStore((s) => s.setSpot);
  // until level 5, point at the button the next tip is done with
  const pending = snapshot && !closed && snapshot.level < 5 ? (Object.entries(tipsDone(snapshot)).find(([, done]) => !done)?.[0] as TipId | undefined) : undefined;
  useEffect(() => {
    setSpot(pending === 'order' ? 'orders' : pending && pending !== 'log' ? 'build' : null);
  }, [pending, setSpot]);
  if (!snapshot) return null;

  const done = tipsDone(snapshot);
  const ids = Object.keys(done) as TipId[];
  const next = closed || snapshot.level >= 5 ? undefined : ids.find((id) => !done[id]);
  // the beginner tips are never talked over in the first levels; after that the news cannot wait
  const cards = next && snapshot.level < 5 ? [] : unlockCards(snapshot.level, seen, snapshot.livestock.length > 0);
  if (cards.length) {
    const read = () => {
      const all = [...seen, ...cards];
      try {
        localStorage.setItem(SEEN_KEY, JSON.stringify(all));
      } catch {
        // without storage the card simply returns next visit
      }
      setSeen(all);
    };
    return (
      <div data-testid="unlock-card" role="status" className="kk-strip">
        <Icon name="star" size={24} />
        {cards.length === 1 ? (
          <strong className="kk-grow">{t(locale, `unlock.${cards[0]}`)}</strong>
        ) : (
          // several at once make one card: their names, and the sentences on a tap
          <button type="button" className="kk-tip kk-grow" data-testid="btn-unlock-open" aria-expanded={open} onClick={() => setOpen(!open)}>
            <strong>
              {t(locale, 'unlock.many')} {cards.map((id) => t(locale, `unlock.name.${id}`)).join(', ')}
            </strong>
            {open && (
              <ul>
                {cards.map((id) => (
                  <li key={id}>{t(locale, `unlock.${id}`)}</li>
                ))}
              </ul>
            )}
          </button>
        )}
        <button type="button" className="kk-round" data-testid="btn-unlock-close" onClick={read} aria-label={t(locale, 'tip.close')}>
          <Icon name="close" size={24} />
        </button>
      </div>
    );
  }
  if (!next) return null;
  const close = () => {
    try {
      localStorage.setItem(CLOSED_KEY, '1');
    } catch {
      // without storage the list simply returns next visit
    }
    setClosed(true);
  };

  return (
    <div data-testid="tips" className="kk-strip">
      <span className="kk-step">
        {ids.filter((id) => done[id]).length}/{ids.length}
      </span>
      <button type="button" className="kk-tip kk-grow" data-testid="btn-tips-open" aria-expanded={open} onClick={() => setOpen(!open)}>
        <strong>{t(locale, `tip.${next}`)}</strong>
        {open && (
          <ul>
            {ids.map((id) => (
              <li key={id} data-done={done[id]}>
                {done[id] ? <Icon name="check" size={16} /> : '○'} {t(locale, `tip.${id}`)}
              </li>
            ))}
          </ul>
        )}
      </button>
      <button type="button" className="kk-round" data-testid="btn-tips-close" onClick={close} aria-label={t(locale, 'tip.close')}>
        <Icon name="close" size={24} />
      </button>
    </div>
  );
}
