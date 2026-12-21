import React from 'react';
import { t, type Locale } from '@/data/localization/strings';

/** Says how many starred goods an action would spend, before it does (GDD §13.7). */
export function Stars({ n, locale }: { n: number; locale: Locale }): React.ReactElement | null {
  if (n <= 0) return null;
  return (
    <span data-testid="spends-stars" title={t(locale, 'quality.spends')} aria-label={`${t(locale, 'quality.spends')}: ${n}`}>
      {' '}
      ★{n}
    </span>
  );
}
