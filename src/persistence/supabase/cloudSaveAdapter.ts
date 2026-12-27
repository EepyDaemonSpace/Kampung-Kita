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

export interface BoardRow {
  place: number;
  name: string;
  points: number;
  /** The player asking. */
  me: boolean;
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

  /**
   * The signed-in account; a guest's silent one does not count. Read from the stored session, so it also answers
   * offline.
   */
  async getSessionUserId(): Promise<string | null> {
    if (!this.client) return null;
    const { data } = await this.client.auth.getSession();
    const user = data.session?.user;
    return !user || user.is_anonymous ? null : user.id;
  }

  /** Gives a guest a silent account for the server's town (ADR-0006), when there is none yet. Needs a connection. */
  async ensureGuestAccount(): Promise<void> {
    if (!this.client) return;
    const { data } = await this.client.auth.getSession();
    if (!data.session) await this.client.auth.signInAnonymously();
  }

  /** Tells of signing in and out. */
  onSessionChange(listener: (userId: string | null, guest: boolean) => void): () => void {
    const sub = this.client?.auth.onAuthStateChange((_event, session) => listener(session?.user.id ?? null, session?.user.is_anonymous ?? true));
    return () => sub?.data.subscription.unsubscribe();
  }

  /** Leaves for Google's sign-in page and comes back to the game. */
  async signInWithGoogle(): Promise<{ ok: boolean }> {
    if (!this.client) return { ok: false };
    const options = { redirectTo: window.location.origin + window.location.pathname };
    const { data } = await this.client.auth.getSession();
    // a guest's account becomes the Google one, so the town the server holds comes with it
    const { error } = data.session?.user.is_anonymous
      ? await this.client.auth.linkIdentity({ provider: 'google', options })
      : await this.client.auth.signInWithOAuth({ provider: 'google', options });
    return { ok: !error };
  }

  /** Back from linking a Google account that already has its own town: sign in to that one instead. */
  async finishLink(): Promise<void> {
    if (!this.client || !/error_code=identity_already_exists/.test(window.location.search + window.location.hash)) return;
    window.history.replaceState(null, '', window.location.pathname);
    await this.client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + window.location.pathname } });
  }

  async signOut(): Promise<void> {
    if (!this.client) return;
    await this.client.auth.signOut();
  }

  /** A week's leaderboard (top 50 and the player's own row); null when it could not be reached. */
  async weeklyBoard(week: number): Promise<BoardRow[] | null> {
    if (!this.client) return null;
    const { data, error } = await this.client.rpc('weekly_board', { p_week: week });
    return error ? null : (data as BoardRow[]);
  }

  /** The name this account plays the leaderboard under, if it chose one. */
  async villageName(userId: string): Promise<string | null> {
    if (!this.client) return null;
    const { data } = await this.client.from('village_names').select('name').eq('user_id', userId).maybeSingle();
    return (data?.name as string | undefined) ?? null;
  }

  /** Records the account's name. It is chosen once: an account that has one keeps it. */
  async setVillageName(userId: string, name: string): Promise<void> {
    await this.client?.from('village_names').insert({ user_id: userId, name });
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
