import React from 'react';
import { t } from '@/data/localization/strings';
import type { SimulationSummary } from '@/domain/simulation/coordinator';
import { readyThings } from '@/domain/town/ready';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon, Panel } from '@/ui/theme';
import cropsArt from '@/assets/gen/icon_rice.webp';
import jobsArt from '@/assets/gen/icon_prepared_meal.webp';
import animalsArt from '@/assets/gen/icon_eggs.webp';

interface OfflineSummaryModalProps {
  summary: SimulationSummary | null;
  onClose: () => void;
}

export function OfflineSummaryModal({
  summary,
  onClose,
}: OfflineSummaryModalProps): React.ReactElement | null {
  const { locale, snapshot, dispatch } = useGameStore();
  if (!summary) return null;
  const waiting = snapshot ? readyThings(snapshot).length : 0;

  return (
    <Panel dialog testId="offline-summary-modal" title={t(locale, 'offline.title')} onClose={onClose}>
      <div className="kk-stats">
        {(
          [
            ['offline.crops', summary.cropsReady, cropsArt],
            ['offline.jobs', summary.jobsDone, jobsArt],
            ['offline.animals', summary.animalsReady, animalsArt],
          ] as const
        ).map(([key, count, art]) => (
          <div key={key} className="kk-card column" title={t(locale, key)}>
            <img src={art} alt={t(locale, key)} width={52} height={52} style={{ objectFit: 'contain', alignSelf: 'center' }} />
            <strong>×{count}</strong>
          </div>
        ))}
      </div>
      {waiting > 0 && (
        <button
          type="button"
          className="kk-btn leaf"
          data-testid="btn-offline-collect"
          onClick={() => {
            dispatch?.({ type: 'COLLECT_ALL' });
            onClose();
          }}
        >
          <Icon name="check" size={26} /> {t(locale, 'hud.collect')} ({waiting})
        </button>
      )}
      <button type="button" className="kk-btn gold" data-testid="btn-offline-ok" onClick={onClose}>
        {t(locale, 'offline.close')}
      </button>
    </Panel>
  );
}
