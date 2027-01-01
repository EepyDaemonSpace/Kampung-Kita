import React, { useEffect, useState } from 'react';
import { cloudAdapter } from '@/app/cloud';
import { t } from '@/data/localization/strings';
import { weekOf } from '@/domain/pacu/pacu';
import type { BoardRow } from '@/persistence/supabase/cloudSaveAdapter';
import { useGameStore } from '@/ui/stores/useGameStore';
import { GoogleIcon, Panel } from '@/ui/theme';

/** This week's real villages. Anyone may look; only Google sign-ins are listed. */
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
  const { locale } = useGameStore();
  const [rows, setRows] = useState<BoardRow[] | null | 'wait'>('wait');
  const [signedIn, setSignedIn] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void cloudAdapter.weeklyBoard(week).then(setRows, () => setRows(null));
    void cloudAdapter.getSessionUserId().then((id) => setSignedIn(id !== null));
  }, [week]);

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
      {!signedIn && cloudAdapter.isConfigured() && (
        <button type="button" className="kk-btn gold" data-testid="btn-board-google" onClick={() => void cloudAdapter.signInWithGoogle().then((r) => setFailed(!r.ok))}>
          <GoogleIcon />
          {t(locale, 'board.signin')}
        </button>
      )}
      {failed && <span role="alert">{t(locale, 'cloud.error')}</span>}
      <span>{t(locale, 'board.hint')}</span>
    </div>
  );
}
