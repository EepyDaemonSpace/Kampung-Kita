import React, { useState } from 'react';
import { createSavePayload } from '@/persistence/migrations/saveSchema';
import {
  classifyCloudConflict,
  CloudSaveAdapter,
  type ConflictStatus,
} from '@/persistence/supabase/cloudSaveAdapter';
import type { GameState } from '@/domain/world/starterWorld';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Panel } from '@/ui/theme';

const cloudAdapter = new CloudSaveAdapter();

export function CloudSyncModal(): React.ReactElement | null {
  const { cloudOpen, snapshot, locale, dispatch, toggleCloud } = useGameStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [conflict, setConflict] = useState<{
    status: ConflictStatus;
    userId: string;
    cloudState?: GameState;
  } | null>(null);

  if (!cloudOpen || !snapshot || !dispatch) return null;

  const isId = locale === 'id';

  const handleSyncCheck = async () => {
    const userId = await cloudAdapter.getSessionUserId();
    if (!userId) {
      setStatusMsg(isId ? 'Silakan masuk terlebih dahulu.' : 'Please sign in first.');
      return;
    }
    const localPayload = createSavePayload(snapshot, 1, Date.now());
    const cloudRecord = await cloudAdapter.fetchCloudSave(userId);
    const result = classifyCloudConflict(localPayload, cloudRecord);

    if (result.status === 'NO_CLOUD_SAVE' || result.status === 'CLOUD_OLDER') {
      const up = await cloudAdapter.uploadCloudSave(userId, localPayload);
      setStatusMsg(
        up.ok
          ? isId
            ? 'Tersinkron ke cloud!'
            : 'Synced to cloud!'
          : (up.error ?? 'Sync failed'),
      );
      return;
    }

    if (result.status === 'SAME_REVISION') {
      setStatusMsg(isId ? 'Save sudah sinkron.' : 'Already in sync.');
      return;
    }

    setConflict({
      status: result.status,
      userId,
      cloudState: result.cloudPayload?.state,
    });
  };

  const handleSignIn = async () => {
    const res = await cloudAdapter.signInWithEmail(email, password);
    if (!res.ok) {
      setStatusMsg(res.error ?? 'Sign-in failed');
      return;
    }
    await handleSyncCheck();
  };

  return (
    <Panel dialog testId="cloud-sync-modal" title={isId ? 'Sinkronisasi Cloud' : 'Cloud Sync'} onClose={toggleCloud}>
        {!cloudAdapter.isConfigured() ? (
          <p>
            {isId
              ? 'Simpan di cloud belum tersedia. Kampungmu tersimpan di perangkat ini.'
              : 'Cloud save is not available yet. Your town is saved on this device.'}
          </p>
        ) : conflict ? (
          <div className="kk-body">
            <span>
              {isId
                ? `Konflik save terdeteksi (${conflict.status}). Pilih versi yang disimpan:`
                : `Save conflict detected (${conflict.status}). Choose which version to keep:`}
            </span>
            <button
              type="button"
              onClick={async () => {
                const payload = createSavePayload(snapshot, 1, Date.now());
                await cloudAdapter.uploadCloudSave(conflict.userId, payload);
                setConflict(null);
                setStatusMsg(isId ? 'Save lokal diunggah.' : 'Local save uploaded.');
              }}
              className="kk-btn"
            >
              {isId ? 'Gunakan Save Lokal' : 'Keep Local Save'}
            </button>
            {conflict.cloudState && (
              <button
                type="button"
                onClick={() => {
                  dispatch({ type: 'HYDRATE_STATE', state: conflict.cloudState! });
                  setConflict(null);
                  setStatusMsg(isId ? 'Save cloud dimuat.' : 'Cloud save loaded.');
                }}
                className="kk-btn"
              >
                {isId ? 'Gunakan Save Cloud' : 'Use Cloud Save'}
              </button>
            )}
          </div>
        ) : (
          <div className="kk-body">
            <input
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="kk-input"
            />
            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="kk-input"
            />
            <button
              type="button"
              onClick={handleSignIn}
              className="kk-btn gold"
            >
              {isId ? 'Masuk & Sinkronkan' : 'Sign In & Sync'}
            </button>
          </div>
        )}

        {statusMsg && <strong>{statusMsg}</strong>}
    </Panel>
  );
}
