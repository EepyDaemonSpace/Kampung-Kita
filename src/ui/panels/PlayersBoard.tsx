import React, { useEffect, useState } from 'react';
import { cloudAdapter } from '@/app/cloud';
import { t } from '@/data/localization/strings';
import { weekOf } from '@/domain/pacu/pacu';
import { readVillageName } from '@/persistence/villageName';
import type { BoardRow } from '@/persistence/supabase/cloudSaveAdapter';
import { useGameStore } from '@/ui/stores/useGameStore';
import { GoogleIcon, Panel } from '@/ui/theme';

/** This week's real villages. Anyone may look; only a Google sign-in with a village name is listed. */
export function PlayersBoard(): React.ReactElement | null {
  const { boardOpen, snapshot, locale, toggleBoard } = useGameStore();
  if (!boardOpen || !snapshot) return null;
  return (
    <Panel dialog testId="leaderboard-modal" title={t(locale, 'board.title')} onClose={toggleBoard}>
      <div className="kk-body">
        <Board week={weekOf(snapshot.lastSimAt)} />
      </div>
    </Panel>
  );
}

function Board({ week }: { week: number }): React.ReactElement {
  const { locale, setVillageName } = useGameStore();
  const [rows, setRows] = useState<BoardRow[] | null | 'wait'>('wait');
  const [userId, setUserId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [saved, setSaved] = useState('');
  const [failed, setFailed] = useState(false);

  const load = () => void cloudAdapter.weeklyBoard(week).then(setRows, () => setRows(null));
  useEffect(() => {
    load();
    void cloudAdapter.getSessionUserId().then(async (id) => {
      setUserId(id);
      const own = id ? await cloudAdapter.villageName(id) : null;
      // not online yet (it was chosen offline): offer the device's, ready to send
      setName(own ?? (id ? readVillageName() : ''));
      setSaved(own ?? '');
    });
  }, [week]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const next = name.trim();
    if (!userId || next.length < 3) return;
    const ok = await cloudAdapter.setVillageName(userId, next);
    setFailed(!ok);
    if (!ok) return;
    setVillageName(next);
    setName(next);
    setSaved(next);
    load();
  };

  return (
    <div className="kk-card column" data-testid="players-board">
      {rows === 'wait' ? (
        <span>{t(locale, 'cloud.wait')}</span>
      ) : rows === null ? (
        <span>{t(locale, 'board.offline')}</span>
      ) : rows.length === 0 ? (
        <span>{t(locale, 'board.empty')}</span>
      ) : (
        rows.map((row) => (
          <span key={row.place} className="kk-who">
            <span>{row.place}</span>
            <span className="kk-grow">{row.me ? <strong>{row.name}</strong> : row.name}</span>
            <b>{row.points}</b>
          </span>
        ))
      )}
      {userId ? (
        <form style={{ display: 'grid', gap: 8 }} onSubmit={(event) => void save(event)}>
          <label style={{ display: 'grid', gap: 4 }}>
            {t(locale, 'board.name')}
            <input className="kk-input" data-testid="board-name" value={name} minLength={3} maxLength={20} required onChange={(e) => setName(e.target.value)} />
          </label>
          <button type="submit" className="kk-btn gold" data-testid="btn-board-save" disabled={name.trim().length < 3 || name.trim() === saved}>
            {t(locale, saved ? 'board.rename' : 'board.join')}
          </button>
          {failed && <span role="alert">{t(locale, 'cloud.error')}</span>}
        </form>
      ) : (
        cloudAdapter.isConfigured() && (
          <button type="button" className="kk-btn gold" data-testid="btn-board-google" onClick={() => void cloudAdapter.signInWithGoogle()}>
            <GoogleIcon />
            {t(locale, 'board.signin')}
          </button>
        )
      )}
      <span>{t(locale, 'board.hint')}</span>
    </div>
  );
}
