import { beforeEach, describe, expect, it, vi } from 'vitest';

const KEY = 'sb-town-auth-token';
type Session = { user: { id: string; is_anonymous: boolean } } | null;

const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
  signInAnonymously: vi.fn(),
  linkIdentity: vi.fn(async () => ({ error: new Error('offline') })),
  signInWithOAuth: vi.fn(async () => ({ error: null })),
  onAuthStateChange: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ auth }) }));

const { CloudSaveAdapter } = await import('@/persistence/supabase/cloudSaveAdapter');

/** A visit with this sign-in on the device, which the library could not renew. */
function visit(stored: Session, hash = '') {
  const kept = new Map(stored ? [[KEY, JSON.stringify(stored)]] : []);
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  });
  vi.stubGlobal('location', { hash });
  vi.stubGlobal('window', { location: { origin: 'https://game.test', pathname: '/' } });
  auth.getSession.mockResolvedValue({ data: { session: null } });
  return { adapter: new CloudSaveAdapter('https://town.supabase.co', 'anon'), kept };
}
const google: Session = { user: { id: 'g1', is_anonymous: false } };
const guest: Session = { user: { id: 'a1', is_anonymous: true } };

describe('an account whose sign-in could not be renewed offline', () => {
  beforeEach(() => vi.clearAllMocks());

  it('is still known, without waiting for the network', async () => {
    const { adapter } = visit(google);
    auth.getSession.mockReturnValue(new Promise(() => undefined));
    expect(await adapter.getSessionUser()).toEqual({ id: 'g1', guest: false });
    expect(await adapter.getSessionUserId()).toBe('g1');
    expect(await visit(guest).adapter.getSessionUser()).toEqual({ id: 'a1', guest: true });
    expect(await visit(guest).adapter.getSessionUserId()).toBeNull();
  });

  it('is not replaced by a new guest account', async () => {
    await visit(google).adapter.ensureGuestAccount();
    await visit(guest).adapter.ensureGuestAccount();
    expect(auth.signInAnonymously).not.toHaveBeenCalled();
    await visit(null).adapter.ensureGuestAccount();
    expect(auth.signInAnonymously).toHaveBeenCalledOnce();
  });

  it('is not reported as signed out, but a real sign-out is', () => {
    const { adapter, kept } = visit(google);
    const heard = vi.fn();
    auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
    adapter.onSessionChange(heard);
    const tell = auth.onAuthStateChange.mock.calls[0]![0] as (event: string, session: Session) => void;
    tell('INITIAL_SESSION', null);
    expect(heard).toHaveBeenLastCalledWith('g1', false);
    kept.clear();
    tell('SIGNED_OUT', null);
    expect(heard).toHaveBeenLastCalledWith(null, true);
  });

  it('keeps a guest linked to their town when they choose Google', async () => {
    expect(await visit(guest).adapter.signInWithGoogle()).toEqual({ ok: false });
    expect(auth.signInWithOAuth).not.toHaveBeenCalled();
  });
});

describe('a sign-in the server no longer accepts', () => {
  beforeEach(() => vi.clearAllMocks());

  /** The library's ear, and what it does when the server refuses to renew: forget the sign-in, then say so. */
  function listening(stored: Session) {
    const v = visit(stored);
    auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
    v.adapter.onSessionChange(vi.fn());
    const tell = auth.onAuthStateChange.mock.calls.at(-1)![0] as (event: string, session: Session) => void;
    return { ...v, tell, end: () => (v.kept.delete(KEY), tell('SIGNED_OUT', null)) };
  }

  it('asks a Google player to sign in again, and makes no guest account meanwhile', async () => {
    const { adapter, end, kept } = listening(google);
    expect(adapter.signInExpired()).toBe(false);
    end();
    expect(adapter.signInExpired()).toBe(true);
    await adapter.ensureGuestAccount();
    expect(auth.signInAnonymously).not.toHaveBeenCalled();
    // still so after a reload
    expect(kept.size).toBe(1);
    expect(new CloudSaveAdapter('https://town.supabase.co', 'anon').signInExpired()).toBe(true);
  });

  it('stops asking once signed in again, or once they choose to be a guest', async () => {
    const back = listening(google);
    back.end();
    back.tell('SIGNED_IN', google);
    expect(back.adapter.signInExpired()).toBe(false);

    const stay = listening(google);
    stay.end();
    stay.adapter.playAsGuest();
    expect(stay.adapter.signInExpired()).toBe(false);
    await stay.adapter.ensureGuestAccount();
    expect(auth.signInAnonymously).toHaveBeenCalledOnce();
  });

  it('does not ask a player who is only offline, one who signed out, or a guest', async () => {
    const offline = listening(google);
    offline.tell('INITIAL_SESSION', null);
    expect(offline.adapter.signInExpired()).toBe(false);

    const left = listening(google);
    auth.signOut.mockImplementation(async () => left.end());
    await left.adapter.signOut();
    expect(left.adapter.signInExpired()).toBe(false);

    const guestly = listening(guest);
    guestly.end();
    expect(guestly.adapter.signInExpired()).toBe(false);
  });
});

describe('a Google sign-in that cannot start', () => {
  beforeEach(() => vi.clearAllMocks());

  it('says so when the library throws', async () => {
    auth.signInWithOAuth.mockRejectedValueOnce(new Error('broken'));
    expect(await visit(null).adapter.signInWithGoogle()).toEqual({ ok: false });
  });

  it('says so at once without a connection, instead of trying for half a minute', async () => {
    const { adapter } = visit(guest);
    vi.stubGlobal('navigator', { onLine: false });
    expect(await adapter.signInWithGoogle()).toEqual({ ok: false });
    expect(auth.linkIdentity).not.toHaveBeenCalled();
    vi.stubGlobal('navigator', { onLine: true });
  });
});

it('takes the new account, not the stored guest, when back from Google', async () => {
  const { adapter, kept } = visit(guest, '#access_token=x');
  // the library stores what the address holds before it answers
  auth.getSession.mockImplementation(async () => {
    kept.set(KEY, JSON.stringify(google));
    return { data: { session: google } };
  });
  expect(await adapter.getSessionUserId()).toBe('g1');
});

it('treats a damaged stored sign-in as none', async () => {
  const { adapter, kept } = visit(google);
  kept.set(KEY, '{');
  expect(await adapter.getSessionUser()).toBeNull();
});
