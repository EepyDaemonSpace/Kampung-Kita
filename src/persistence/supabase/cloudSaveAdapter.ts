import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { SyncReply, SyncRequest } from '@/application/serverTown';
import {
  CURRENT_SAVE_SCHEMA_VERSION,
  parseAndMigrateSave,
  type SavePayload,
} from '@/persistence/migrations/saveSchema';

export type ConflictStatus =
  | 'NO_CLOUD_SAVE'
  | 'CLOUD_OLDER'
  | 'CLOUD_NEWER'
  | 'SAME_REVISION'
  | 'INCOMPATIBLE_SCHEMA'
  | 'INVALID_CLOUD_PAYLOAD';

export interface CloudSaveRecord {
  save_data: unknown;
  schema_version: number;
  revision: number;
  updated_at: string;
}

export function classifyCloudConflict(
  local: SavePayload,
  cloudRecord: CloudSaveRecord | null,
): { status: ConflictStatus; cloudPayload?: SavePayload } {
  if (!cloudRecord) {
    return { status: 'NO_CLOUD_SAVE' };
  }

  if (cloudRecord.schema_version > CURRENT_SAVE_SCHEMA_VERSION) {
    return { status: 'INCOMPATIBLE_SCHEMA' };
  }

  const parsed = parseAndMigrateSave(cloudRecord.save_data);
  if (!parsed.ok) {
    return { status: 'INVALID_CLOUD_PAYLOAD' };
  }

  if (cloudRecord.revision === local.revision && parsed.payload.savedAt === local.savedAt) {
    return { status: 'SAME_REVISION', cloudPayload: parsed.payload };
  }

  if (
    cloudRecord.revision > local.revision ||
    (cloudRecord.revision === local.revision && parsed.payload.savedAt > local.savedAt)
  ) {
    return { status: 'CLOUD_NEWER', cloudPayload: parsed.payload };
  }

  return { status: 'CLOUD_OLDER', cloudPayload: parsed.payload };
}

export class CloudSaveAdapter {
  private client: SupabaseClient | null = null;

  constructor(
    url = import.meta.env.VITE_SUPABASE_URL as string | undefined,
    anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined,
  ) {
    if (url && anonKey) {
      this.client = createClient(url, anonKey);
    }
  }

  isConfigured(): boolean {
    return this.client !== null;
  }

  /** Read from the browser's stored session, so it also answers offline. */
  async getSessionUserId(): Promise<string | null> {
    if (!this.client) return null;
    const { data } = await this.client.auth.getSession();
    return data.session?.user.id ?? null;
  }

  /** Tells of signing in and out. */
  onSessionChange(listener: (userId: string | null) => void): () => void {
    const sub = this.client?.auth.onAuthStateChange((_event, session) => listener(session?.user.id ?? null));
    return () => sub?.data.subscription.unsubscribe();
  }

  /** Leaves for Google's sign-in page and comes back to the game. */
  async signInWithGoogle(): Promise<{ ok: boolean }> {
    if (!this.client) return { ok: false };
    const { error } = await this.client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + window.location.pathname },
    });
    return { ok: !error };
  }

  async signOut(): Promise<void> {
    if (!this.client) return;
    await this.client.auth.signOut();
  }

  /** Asks the server's town (ADR-0006); null when it could not be reached. */
  async callTown(request: SyncRequest): Promise<SyncReply | null> {
    if (!this.client) return null;
    const { data, error } = await this.client.functions.invoke('town', { body: request });
    return error ? null : (data as SyncReply);
  }

  async fetchCloudSave(userId: string): Promise<CloudSaveRecord | null> {
    if (!this.client) return null;
    const { data, error } = await this.client
      .from('game_saves')
      .select('save_data, schema_version, revision, updated_at')
      .eq('user_id', userId)
      .maybeSingle();

    // "could not ask" must not look like "nothing saved", or the upload would write over it
    if (error) throw new Error(error.message);
    if (!data) return null;
    return data as CloudSaveRecord;
  }

  async uploadCloudSave(userId: string, payload: SavePayload): Promise<{ ok: boolean; error?: string }> {
    if (!this.client) return { ok: false, error: 'CLOUD_NOT_CONFIGURED' };
    const { error } = await this.client.from('game_saves').upsert({
      user_id: userId,
      save_data: payload,
      schema_version: payload.schemaVersion,
      revision: payload.revision,
      updated_at: new Date().toISOString(),
    });
    return error ? { ok: false, error: error.message } : { ok: true };
  }
}
