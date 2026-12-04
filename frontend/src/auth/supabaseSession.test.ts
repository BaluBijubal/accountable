import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import { supabaseAuth, supabaseSession, type AuthClient } from './supabaseSession';

type Session = { access_token: string } | null;

/**
 * A stand-in for Supabase's auth client, so no test reaches Supabase (Risk 10). It keeps one
 * session and tells its listeners when it changes, as the real one does across tabs.
 */
function fakeAuth(answer: (email: string, password: string) => { status?: number } | null | Error = () => null) {
  let session: Session = null;
  const listeners = new Set<(event: string, session: Session) => void>();
  const tell = (event: string) => listeners.forEach((listener) => listener(event, session));
  const auth = {
    getSession: vi.fn(async (): ReturnType<AuthClient['getSession']> => ({ data: { session }, error: null })),
    signInWithPassword: vi.fn(async ({ email, password }: { email: string; password: string }) => {
      const result = answer(email, password);
      if (result instanceof Error) throw result;
      if (result === null) {
        session = { access_token: `token-for-${email}` };
        tell('SIGNED_IN');
      }
      return { error: result };
    }),
    signOut: vi.fn(async () => {
      session = null;
      tell('SIGNED_OUT');
    }),
    onAuthStateChange: vi.fn((callback: (event: string, session: Session) => void) => {
      listeners.add(callback);
      callback('INITIAL_SESSION', session);
      return { data: { subscription: { unsubscribe: () => listeners.delete(callback) } } };
    }),
  } satisfies AuthClient;
  const otherTab = (next: Session) => ((session = next), tell(next ? 'SIGNED_IN' : 'SIGNED_OUT'));
  // As Supabase's client does when renewing the token is refused, such as for a person removed
  // there: it ends the session itself, without anyone signing out.
  const ends = () => otherTab(null);
  return { auth, otherTab, ends };
}

describe("the built app's session (SI2, SI4)", () => {
  it('signs in with the email and password, and keeps the session', async () => {
    const { auth } = fakeAuth();
    const session = supabaseSession(auth);
    expect(await session.token()).toBeNull();
    expect(await session.signIn(' maya@example.com ', 'secret')).toBe('ok');
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'maya@example.com', password: 'secret' });
    expect(await session.token()).toBe('token-for-maya@example.com');
  });

  it('says when the email and password are wrong', async () => {
    const session = supabaseSession(fakeAuth(() => ({ status: 400 })).auth);
    expect(await session.signIn('maya@example.com', 'wrong')).toBe('wrong');
    expect(await session.token()).toBeNull();
  });

  it.each([
    ['no reply at all', { status: 0 }],
    ['a server error', { status: 503 }],
    ['too many tries', { status: 429 }],
    ['an error without a status', {}],
    ['a thrown error', new TypeError('Failed to fetch')],
  ])("says the sign-in service couldn't be reached on %s", async (_, answer) => {
    const session = supabaseSession(fakeAuth(() => answer).auth);
    expect(await session.signIn('maya@example.com', 'secret')).toBe('unreachable');
  });

  it("fails with the sign-in service's message when renewing the token can't reach Supabase, keeping the session (concern 20)", async () => {
    const { auth } = fakeAuth();
    // As Supabase's client answers when its token has run out and renewing it fails on the network:
    // no session for now, but it keeps the stored one to try again.
    auth.getSession.mockResolvedValueOnce({
      data: { session: null },
      error: { name: 'AuthRetryableFetchError', message: 'Failed to fetch' },
    });
    const error = await supabaseSession(auth)
      .token()
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 503,
      message: "Accountable can't reach its sign-in service. Try again in a minute.",
    });
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it('gives no token when Supabase refuses to renew it, as for a person removed there (SI5)', async () => {
    const { auth } = fakeAuth();
    // As Supabase's client answers when it has ended the session because renewing it was refused.
    auth.getSession.mockResolvedValueOnce({
      data: { session: null },
      error: { name: 'AuthApiError', message: 'Invalid Refresh Token: Refresh Token Not Found' },
    });
    expect(await supabaseSession(auth).token()).toBeNull();
  });

  it("gives no token when the session can't be read", async () => {
    const { auth } = fakeAuth();
    auth.getSession.mockRejectedValueOnce(new Error('storage refused'));
    expect(await supabaseSession(auth).token()).toBeNull();
  });

  it("signs out of this browser only, even when Supabase can't be reached", async () => {
    const { auth } = fakeAuth();
    const session = supabaseSession(auth);
    await session.signIn('maya@example.com', 'secret');
    await session.signOut();
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    auth.signOut.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(session.signOut()).resolves.toBeUndefined();
  });

  it('follows the session, in this tab and the others, until told to stop', async () => {
    const { auth, otherTab } = fakeAuth();
    const session = supabaseSession(auth);
    const heard: boolean[] = [];
    const stop = session.subscribe((signedIn) => heard.push(signedIn));
    await session.signIn('maya@example.com', 'secret');
    otherTab(null);
    stop();
    otherTab({ access_token: 'later' });
    expect(heard).toEqual([false, true, false]);
  });

  it("says when Supabase's client ends the session itself, but not when the person signs out (SI4, SI5)", async () => {
    const { auth, ends } = fakeAuth();
    const session = supabaseSession(auth);
    const heard: [boolean, boolean][] = [];
    session.subscribe((signedIn, ended = false) => heard.push([signedIn, ended]));
    await session.signIn('maya@example.com', 'secret');
    await session.signOut();
    await session.signIn('maya@example.com', 'secret');
    ends();
    expect(heard).toEqual([
      [false, false],
      [true, false],
      [false, false],
      [true, false],
      [false, true],
    ]);
  });

  it('says nothing more when the person signs out in another tab (SI4)', async () => {
    const here = fakeAuth();
    const session = supabaseSession(here.auth);
    await session.signIn('maya@example.com', 'secret');
    const heard: [boolean, boolean][] = [];
    session.subscribe((signedIn, ended = false) => heard.push([signedIn, ended]));
    // The other tab has its own client, over the same local storage.
    await supabaseSession(fakeAuth().auth).signOut();
    here.otherTab(null);
    expect(heard).toEqual([
      [true, false],
      [false, false],
    ]);
  });

  it('tells a listener that comes later of a session Supabase ended as its client started (SI5)', () => {
    const { auth, ends } = fakeAuth();
    const session = supabaseSession(auth);
    ends();
    const heard: [boolean, boolean][] = [];
    session.subscribe((signedIn, ended = false) => heard.push([signedIn, ended]));
    expect(heard).toEqual([[false, true]]);
  });

  it("makes Supabase's client for the project without reaching it", () => {
    const auth = supabaseAuth('https://project.supabase.example', 'sb_publishable_example');
    expect(typeof auth.signInWithPassword).toBe('function');
  });
});
