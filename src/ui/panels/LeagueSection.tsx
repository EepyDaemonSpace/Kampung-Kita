import React from 'react';
import { ECONOMY } from '@/data/balance/economy';
import { t } from '@/data/localization/strings';
import { leagueOpen, placeOf, rivalScoresNow, TIERS } from '@/domain/league/league';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon } from '@/ui/theme';
import { Reward } from '@/ui/game';

/** This week's Lomba Desa: your village among the computer villages (GDD v4 §4.6). */
export function LeagueSection(): React.ReactElement | null {
  const { snapshot, locale } = useGameStore();
  if (!snapshot) return null;
  const L = ECONOMY.league;
  if (!leagueOpen(snapshot)) {
    return (
      <div className="kk-card">
        <Icon name="lock" size={14} /> {t(locale, 'feature.lomba')} · Lv {L.level}
      </div>
    );
  }
  const { league } = snapshot;
  const place = placeOf(snapshot);
  const scores = rivalScoresNow(snapshot).sort((a, b) => b - a);
  // the lines that matter: the last place that goes up, the last that stays
  const lines = [
    { mark: <Icon name="crown" size={22} />, label: t(locale, 'league.top'), points: scores[0] },
    { mark: '▲', label: `${t(locale, 'league.up')} (${L.promote})`, points: scores[L.promote - 1] },
    { mark: '▼', label: `${t(locale, 'league.down')} (${L.villages - L.relegate + 1})`, points: scores[L.villages - L.relegate - 1] },
  ];

  return (
    <>
      <div className="kk-card column" data-testid="league" title={t(locale, 'league.hint')}>
        <div className="kk-bottom">
          <strong>
            <Icon name="star" size={24} /> {t(locale, `tier.${TIERS[league.tier]}`)}
          </strong>
          <span className={`kk-tag ${place <= L.promote ? 'good' : place > L.villages - L.relegate ? 'short' : ''}`}>
            {t(locale, 'league.place')} {place}/{L.villages}
          </span>
        </div>
        <span className="kk-meter2" role="img" aria-label={`${t(locale, 'league.points')} ${league.points}`}>
          <i style={{ width: `${Math.min(100, (league.points / Math.max(1, scores[L.promote - 1])) * 100)}%` }} />
          <b>
            {league.points} / {scores[L.promote - 1]}
          </b>
        </span>
        {lines.map((line) => (
          <span key={line.label} className="kk-who" title={line.label}>
            <span aria-hidden="true">{line.mark}</span>
            <span className="kk-grow">{line.label}</span>
            <b>{line.points}</b>
          </span>
        ))}
        <span>{t(locale, 'league.hint')}</span>
        <span data-testid="league-tax">{t(locale, 'league.tax').replace('{happy}', String(L.happyPoints.happy)).replace('{fine}', String(L.happyPoints.fine))}</span>
      </div>
      {league.last && (
        <div className="kk-card kk-bottom" data-testid="league-last">
          <span>
            {t(locale, 'league.last')}: {league.last.place}/{L.villages}
          </span>
          <Reward kepeng={league.last.kepeng} />
        </div>
      )}
    </>
  );
}
