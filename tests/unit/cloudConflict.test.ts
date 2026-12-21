import { describe, expect, it } from 'vitest';
import { townState as createInitialGameState } from '../fixtures/town';
import { createSavePayload } from '@/persistence/migrations/saveSchema';
import { classifyCloudConflict } from '@/persistence/supabase/cloudSaveAdapter';

describe('cloud save conflict classification (GDD §23.6)', () => {
  it('classifies NO_CLOUD_SAVE, INCOMPATIBLE_SCHEMA, and INVALID_CLOUD_PAYLOAD', () => {
    const local = createSavePayload(createInitialGameState(1000), 1, 1000);

    expect(classifyCloudConflict(local, null).status).toBe('NO_CLOUD_SAVE');

    expect(
      classifyCloudConflict(local, {
        save_data: local,
        schema_version: 99,
        revision: 1,
        updated_at: new Date(1000).toISOString(),
      }).status,
    ).toBe('INCOMPATIBLE_SCHEMA');

    expect(
      classifyCloudConflict(local, {
        save_data: { broken: true },
        schema_version: 2,
        revision: 1,
        updated_at: new Date(1000).toISOString(),
      }).status,
    ).toBe('INVALID_CLOUD_PAYLOAD');
  });

  it('distinguishes CLOUD_NEWER, CLOUD_OLDER, and SAME_REVISION', () => {
    const local = createSavePayload(createInitialGameState(2000), 2, 2000);
    const newerCloud = createSavePayload(createInitialGameState(3000), 3, 3000);
    const olderCloud = createSavePayload(createInitialGameState(1000), 1, 1000);

    expect(
      classifyCloudConflict(local, {
        save_data: newerCloud,
        schema_version: 2,
        revision: 3,
        updated_at: new Date(3000).toISOString(),
      }).status,
    ).toBe('CLOUD_NEWER');

    expect(
      classifyCloudConflict(local, {
        save_data: olderCloud,
        schema_version: 2,
        revision: 1,
        updated_at: new Date(1000).toISOString(),
      }).status,
    ).toBe('CLOUD_OLDER');

    expect(
      classifyCloudConflict(local, {
        save_data: local,
        schema_version: 2,
        revision: 2,
        updated_at: new Date(2000).toISOString(),
      }).status,
    ).toBe('SAME_REVISION');
  });
});
