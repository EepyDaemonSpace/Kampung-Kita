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

/** Who is signed in; `guest` is a silent account made for someone who did not use Google. */
export interface Account {
  id: string;
  guest: boolean;
}

/** Set while a Google player whose sign-in the server refused has not yet said how to go on. */
const EXPIRED_KEY = 'kk_signin_expired';

export class CloudSaveAdapter {
  private client: SupabaseClient | null = null;
  private storageKey = '';
  /** Google's answer is in the address: the sign-in on the device is not the newest one. */
  private returning = false;
  /** The last account known here, to tell a sign-in that ended by itself from there being none. */
  private last: Account | null = null;

  constructor(
    url = import.meta.env.VITE_SUPABASE_URL as string | undefined,
    anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined,
  ) {
    if (url && anonKey) {
      // the library's own default, written out because `stored` reads it too: another name would sign everyone out
      this.storageKey = `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;
      // read before the library takes it out of the address
      this.returning = /[#&]access_token=/.test(globalThis.location?.hash ?? '');
      this.last = this.stored();
      this.client = createClient(url, anonKey, { auth: { storageKey: this.storageKey } });
    }
  }

  isConfigured(): boolean {
    return this.client !== null;
  }

  /**
   * The sign-in kept on this device. The library says "no session" when an hour-old one cannot be renewed offline, but
   * only a real sign-out takes it out of storage.
   */
  private stored(): Account | null {
    try {
      const user = (JSON.parse(localStorage.getItem(this.storageKey) ?? 'null') as { user?: { id?: string; is_anonymous?: boolean } } | null)?.user;
      return user?.id ? { id: user.id, guest: user.is_anonymous ?? false } : null;
    } catch {
      return null;
    }
  }

  /** The account on this device, a guest's silent one too. Answers at once and offline, except on the way back from Google. */
  async getSessionUser(): Promise<Account | null> {
    if (!this.client) return null;
    // the library finishes reading the address before it answers
    if (this.returning) await this.client.auth.getSession();
    return this.stored();
  }

  /** The signed-in account; a guest's silent one does not count. */
  async getSessionUserId(): Promise<string | null> {
    const user = await this.getSessionUser();
    return !user || user.guest ? null : user.id;
  }

  /** Gives a guest a silent account for the server's town (ADR-0006), when there is none yet. Needs a connection. */
  async ensureGuestAccount(): Promise<void> {
    if (!this.client) return;
    const { data } = await this.client.auth.getSession();
    // first the player says whether to sign in again
    if (this.signInExpired()) return;
    // an account that only could not be renewed must not be replaced by a new one
    if (!data.session && !this.stored()) await this.client.auth.signInAnonymously();
  }

  /** Tells of signing in and out. */
  onSessionChange(listener: (userId: string | null, guest: boolean) => void): () => void {
    const sub = this.client?.auth.onAuthStateChange((_event, session) => {
      const user = session ? { id: session.user.id, guest: session.user.is_anonymous ?? true } : this.stored();
      if (!user && this.last && !this.last.guest) this.markExpired(true);
      if (session) this.markExpired(false);
      this.last = user;
      listener(user?.id ?? null, user?.guest ?? true);
    });
    return () => sub?.data.subscription.unsubscribe();
  }

  private markExpired(expired: boolean): void {
    try {
      if (expired) localStorage.setItem(EXPIRED_KEY, '1');
      else localStorage.removeItem(EXPIRED_KEY);
    } catch {
      // without storage there was no sign-in to keep either
    }
  }

  /** The server ended this player's Google sign-in: ask them to sign in again. Being offline does not count. */
  signInExpired(): boolean {
    try {
      return localStorage.getItem(EXPIRED_KEY) !== null;
    } catch {
      return false;
    }
  }

  /** The player would rather go on as a guest than sign in again. */
  playAsGuest(): void {
    this.markExpired(false);
  }

  /** Leaves for Google's sign-in page and comes back to the game. Never throws: a button that fails must say so. */
  async signInWithGoogle(): Promise<{ ok: boolean }> {
    // offline the library would try for half a minute first
    if (!this.client || navigator.onLine === false) return { ok: false };
    const options = { redirectTo: window.location.origin + window.location.pathname };
    // a guest's account becomes the Google one, so the town the server holds comes with it
    try {
      const { error } = (await this.getSessionUser())?.guest
        ? await this.client.auth.linkIdentity({ provider: 'google', options })
        : await this.client.auth.signInWithOAuth({ provider: 'google', options });
      // e.g. "Manual linking is disabled": a Supabase setting, not something the player can mend
      if (error) console.warn('google sign-in:', error.message);
      return { ok: !error };
    } catch {
      return { ok: false };
    }
  }

  /** Back from linking a Google account that already has its own town: sign in to that one instead. */
  async finishLink(): Promise<void> {
    if (!this.client || !/error_code=identity_already_exists/.test(window.location.search + window.location.hash)) return;
    window.history.replaceState(null, '', window.location.pathname);
    await this.client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + window.location.pathname } });
  }

  async signOut(): Promise<void> {
    if (!this.client) return;
    // asked for, so not a sign-in that ended by itself
    this.last = null;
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
