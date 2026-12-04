import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import { fakeSupabase } from '../test/fakeSupabase';
import type { SessionSource, SessionState } from './session';
import { supabaseAuth, supabaseSession } from './supabaseSession';

// Supabase's own client runs in every test. Only the network beneath it is faked (Risk 10).
let supabase = fakeSupabase();

afterEach(() => {
  supabase.close();
  supabase = fakeSupabase();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Where the session stands, as a listener hears it, from the moment it subscribes. */
function watch(session: SessionSource) {
  const heard: SessionState[] = [];
  const stop = session.subscribe((state) => heard.push(state));
  return { heard, stop };
}

/** Lets Supabase's client run through `ms` of its waits and retries, in no time. */
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

/** Local storage that refuses to store anything more, as when it's full. */
function fullStorage(): Storage {
  return {
    get length() {
      return localStorage.length;
    },
    key: (index) => localStorage.key(index),
    getItem: (key) => localStorage.getItem(key),
    removeItem: (key) => localStorage.removeItem(key),
    clear: () => localStorage.clear(),
    setItem: () => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    },
  };
}

describe("the built app's session (SI2, SI4)", () => {
  it('signs in with the email and password, and keeps the session', async () => {
    const session = supabaseSession(supabase.client());
    expect(await session.token()).toBeNull();
    expect(await session.signIn(' maya@example.com ', 'secret')).toBe('ok');
    expect(await session.token()).toBe('token 1 for Maya Chen');
    expect(supabase.kept()).toBe(true);
  });

  it('says when the email and password are wrong', async () => {
    const session = supabaseSession(supabase.client());
    expect(await session.signIn('maya@example.com', 'wrong')).toBe('wrong');
    expect(await session.token()).toBeNull();
  });

  it.each([
    ['no answer at all', 0],
    ['a server error', 503],
    ['too many tries', 429],
  ])("says the sign-in service couldn't be reached on %s", async (_, status) => {
    supabase.outage(status);
    const session = supabaseSession(supabase.client());
    expect(await session.signIn('maya@example.com', 'secret')).toBe('unreachable');
  });

  it('signs out of this browser only, even when Supabase gives no answer', async () => {
    const session = supabaseSession(supabase.client());
    await session.signIn('maya@example.com', 'secret');
    await session.signOut();
    expect(supabase.asked()).toContain('/logout?scope=local');
    expect(supabase.kept()).toBe(false);

    await session.signIn('maya@example.com', 'secret');
    supabase.outage(0);
    await expect(session.signOut()).resolves.toBeUndefined();
    expect(supabase.kept()).toBe(false);
    expect(await session.token()).toBeNull();
  });

  it('signs out even when local storage refuses its marker, as when it is full (SI4)', async () => {
    const session = supabaseSession(supabase.client(), fullStorage());
    const { heard } = watch(session);
    await session.signIn('maya@example.com', 'secret');
    await session.signOut();
    expect(supabase.kept()).toBe(false);
    expect(await session.token()).toBeNull();
    expect(heard.at(-1)).toBe('signed-out');
  });

  it('follows the session in another tab, until told to stop', async () => {
    const here = supabaseSession(supabase.client());
    const { heard, stop } = watch(here);
    await vi.waitFor(() => expect(heard).toEqual(['signed-out']));
    // The other tab has its own client, over the same local storage.
    const there = supabaseSession(supabase.client());
    await there.signIn('maya@example.com', 'secret');
    await vi.waitFor(() => expect(heard).toEqual(['signed-out', 'signed-in']));
    await there.signOut();
    await vi.waitFor(() => expect(heard).toEqual(['signed-out', 'signed-in', 'signed-out']));
    stop();
    await there.signIn('maya@example.com', 'secret');
    expect(heard).toHaveLength(3);
  });
});

describe('renewing the token', () => {
  it('renews the token kept from the last visit as Accountable opens, so a changed name shows (PE1)', async () => {
    supabase.keptSession('maya@example.com', 1800);
    supabase.rename('maya@example.com', 'Maya Ortiz');
    const session = supabaseSession(supabase.client());
    expect(await session.token()).toBe('token 2 for Maya Ortiz');
  });

  it('holds requests only a few seconds for that, when Supabase gives no answer', async () => {
    vi.useFakeTimers();
    supabase.keptSession('maya@example.com', 1800);
    supabase.outage(0);
    const session = supabaseSession(supabase.client());
    const token = session.token();
    await pass(5000);
    expect(await token).toBe('token 1 for Maya Chen');
  });

  it("fails a request with the sign-in service's message when renewing can't reach Supabase, keeping the session (concern 20)", async () => {
    vi.useFakeTimers();
    supabase.keptSession('maya@example.com', -60);
    supabase.outage(0);
    const session = supabaseSession(supabase.client());
    const failed = session.token().catch((error: unknown) => error);
    await pass(60_000);
    const error = await failed;
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 503,
      message: "Accountable can't reach its sign-in service. Try again in a minute.",
    });
    expect(supabase.kept()).toBe(true);
  });

  it("says Supabase can't be reached as Accountable opens, rather than that nobody is signed in, until it answers (concern 20)", async () => {
    vi.useFakeTimers();
    supabase.keptSession('maya@example.com', -60);
    supabase.outage(0);
    const session = supabaseSession(supabase.client());
    const { heard } = watch(session);
    await pass(40_000);
    expect(heard).toEqual(['unreachable']);

    supabase.outage(null);
    await pass(90_000);
    expect(heard).toEqual(['unreachable', 'signed-in']);
    expect(await session.token()).toMatch(/for Maya Chen$/);
  });

  it('gives no token, and says the session ended, when Supabase refuses to renew it, as for a person removed there (SI5)', async () => {
    const auth = supabase.client();
    const session = supabaseSession(auth);
    const { heard } = watch(session);
    await vi.waitFor(() => expect(heard).toEqual(['signed-out']));
    supabase.lifetime(-1);
    await session.signIn('maya@example.com', 'secret');
    supabase.renewals('refused');
    expect(await session.token()).toBeNull();
    await vi.waitFor(() => expect(heard).toEqual(['signed-out', 'signed-in', 'ended']));

    supabase.lifetime(3600);
    supabase.renewals('given');
    await session.signIn('maya@example.com', 'secret');
    await session.signOut();
    expect(heard).toEqual(['signed-out', 'signed-in', 'ended', 'signed-in', 'signed-out']);
  });

  it('tells a listener that comes later of a session Supabase ended as its client started (SI5)', async () => {
    supabase.keptSession('maya@example.com', -60);
    supabase.renewals('refused');
    const session = supabaseSession(supabase.client());
    expect(await session.token()).toBeNull();
    const { heard } = watch(session);
    expect(heard).toEqual(['ended']);
  });

  it('says nothing more when the person signs out in another tab (SI4)', async () => {
    const here = supabaseSession(supabase.client());
    await here.signIn('maya@example.com', 'secret');
    const { heard } = watch(here);
    await supabaseSession(supabase.client()).signOut();
    await vi.waitFor(() => expect(heard).toEqual(['signed-in', 'signed-out']));
  });

  it("gives no token when the session can't be read", async () => {
    const session = supabaseSession(supabase.client());
    await session.signIn('maya@example.com', 'secret');
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    });
    expect(await session.token()).toBeNull();
  });
});

it("makes Supabase's client for the project without reaching it", async () => {
  const auth = supabaseAuth('https://project.supabase.example', 'sb_publishable_example');
  expect((await auth.getSession()).data.session).toBeNull();
  await auth.stopAutoRefresh();
});
