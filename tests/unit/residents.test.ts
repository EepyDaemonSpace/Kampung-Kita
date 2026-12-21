import { describe, expect, it } from 'vitest';
import { t } from '@/data/localization/strings';
import { RESIDENTS, residentId } from '@/domain/orders/orders';

describe('neighbours (GDD v3 §4.5, §7)', () => {
  it('gives every neighbour a line in both languages', () => {
    for (const name of RESIDENTS) {
      const key = `resident.${residentId(name)}`;
      expect(t('id', key)).not.toBe(key);
      expect(t('en', key)).not.toBe(key);
    }
  });
});
