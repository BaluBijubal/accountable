import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api/client';
import { makeQueryClient } from '../api/queryClient';
import { reportBackendUp } from '../lib/useBackendStatus';
import { fakeApi, reply } from '../test/fakeApi';
import { LOCAL_SESSION_KEY, localSession } from './localSession';
import { fakeSupabase } from '../test/fakeSupabase';
import type { SessionSource, SessionState } from './session';
import { builtSession, chooseSession, SESSION_ENDED, SessionProvider, useSession } from './SessionProvider';
import { supabaseSession } from './supabaseSession';

const CONFIG = {
  supabase_url: 'https://project.supabase.example',
  supabase_publishable_key: 'sb_publishable_example',
  utc_offset: 0,
};

afterEach(() => {
  act(() => reportBackendUp());
  vi.useRealTimers();
});

/** The session as the app sees it, with a query cache holding a deal from before. */
function renderSession(choose: () => Promise<SessionSource>, retryEvery = 3000) {
  const client = makeQueryClient();
  client.setQueryData(['deals', 'detail', 7], { id: 7, name: 'Harbor renewal' });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <SessionProvider choose={choose} retryEvery={retryEvery}>
        {children}
      </SessionProvider>
    </QueryClientProvider>
  );
  const { result } = renderHook(() => useSession(), { wrapper });
  const cached = () => client.getQueryData(['deals', 'detail', 7]);
  return { result, client, cached };
}

/** The stand-in session, made once, so the provider is handed the same one each render. */
function standIn() {
  const source = localSession();
  return { source, choose: () => Promise.resolve(source) };
}

// Supabase's own client, with only the network beneath it faked (Risk 10). Its address is the one
// the backend gives in `GET /api/config`.
let supabase = fakeSupabase(CONFIG.supabase_url);
afterEach(() => {
  supabase.close();
  supabase = fakeSupabase(CONFIG.supabase_url);
});

/** A session that says only what it's told, for where the provider goes with each state. */
function toldSession() {
  let listener: ((state: SessionState) => void) | null = null;
  const source: SessionSource = {
    token: async () => null,
    signIn: async () => 'ok',
    signOut: async () => {},
    subscribe: (next) => {
      listener = next;
      return () => (listener = null);
    },
  };
  return {
    choose: () => Promise.resolve(source),
    subscribed: () => listener !== null,
    tell: (state: SessionState) => act(() => listener?.(state)),
  };
}

/** A reply the test sends when it's ready. */
function heldReply() {
  let answer: (value: unknown) => void = () => {};
  const promise = new Promise((resolve) => (answer = resolve));
  return { promise, answer };
}

describe('the session (SI1, SI4)', () => {
  it('is loading, then signed out, then signed in', async () => {
    const { choose } = standIn();
    const { result } = renderSession(choose);
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('signed-out'));
    expect(result.current.prefill?.email).toBe('robin@example.com');

    await act(async () => expect(await result.current.signIn('robin@example.com', 'stand-in')).toBe('ok'));
    expect(result.current.status).toBe('signed-in');
  });

  it("passes on a sign-in that didn't work", async () => {
    const { choose } = standIn();
    const { result } = renderSession(choose);
    await waitFor(() => expect(result.current.status).toBe('signed-out'));
    await act(async () => expect(await result.current.signIn('robin', 'stand-in')).toBe('wrong'));
    expect(result.current.status).toBe('signed-out');
  });

  it("can't sign in before the session is ready", async () => {
    const { result } = renderSession(() => new Promise(() => {}));
    expect(await result.current.signIn('robin@example.com', 'stand-in')).toBe('unreachable');
  });

  it('drops the data the browser kept when signing out, and starts each sign-in with none of it', async () => {
    localStorage.setItem(LOCAL_SESSION_KEY, 'robin@example.com');
    const { choose } = standIn();
    const { result, client, cached } = renderSession(choose);
    await waitFor(() => expect(result.current.status).toBe('signed-in'));
    expect(cached()).toBeDefined();

    await act(() => result.current.signOut());
    expect(result.current.status).toBe('signed-out');
    expect(result.current.message).toBeNull();
    expect(cached()).toBeUndefined();

    client.setQueryData(['deals', 'detail', 7], { id: 7, name: 'A late save' });
    await act(() => result.current.signIn('tess@example.com', 'stand-in'));
    expect(cached()).toBeUndefined();
  });

  it('signs out when another tab does, and drops the data', async () => {
    localStorage.setItem(LOCAL_SESSION_KEY, 'robin@example.com');
    const { choose } = standIn();
    const { result, cached } = renderSession(choose);
    await waitFor(() => expect(result.current.status).toBe('signed-in'));

    act(() => {
      localStorage.removeItem(LOCAL_SESSION_KEY);
      window.dispatchEvent(new StorageEvent('storage', { key: LOCAL_SESSION_KEY, newValue: null }));
    });
    expect(result.current.status).toBe('signed-out');
    expect(cached()).toBeUndefined();
  });

  it('gives every request the token', async () => {
    localStorage.setItem(LOCAL_SESSION_KEY, 'robin@example.com');
    const { choose } = standIn();
    const { result } = renderSession(choose);
    await waitFor(() => expect(result.current.status).toBe('signed-in'));
    fakeApi({ 'GET /api/me': { name: 'Robin Voss', email: 'robin@example.com' } });
    await api.get('/me');
    expect(vi.mocked(fetch).mock.calls[0][1]?.headers).toMatchObject({
      Authorization: 'Bearer local:robin@example.com',
    });
  });
});

describe('a session that ends some other way (SI5)', () => {
  it('ends on a 401, with its message, and drops the data', async () => {
    localStorage.setItem(LOCAL_SESSION_KEY, 'robin@example.com');
    const { choose } = standIn();
    const { result, cached } = renderSession(choose);
    await waitFor(() => expect(result.current.status).toBe('signed-in'));
    fakeApi({ 'GET /api/deals/7': reply(401, { detail: 'Sign in to continue' }) });

    await act(() => api.get('/deals/7').catch(() => undefined));
    expect(result.current.status).toBe('signed-out');
    expect(result.current.message).toBe(SESSION_ENDED);
    expect(cached()).toBeUndefined();
    expect(localStorage.getItem(LOCAL_SESSION_KEY)).toBeNull();

    await act(() => result.current.signIn('robin@example.com', 'stand-in'));
    expect(result.current.message).toBeNull();
  });

  it("ends with its message when Supabase's client ends it, as for a person removed there, and drops the data", async () => {
    const source = supabaseSession(supabase.client());
    const { result, client, cached } = renderSession(() => Promise.resolve(source));
    await waitFor(() => expect(result.current.status).toBe('signed-out'));
    // The token runs out at once, and Supabase refuses to renew it.
    supabase.lifetime(-1);
    await act(() => result.current.signIn('maya@example.com', 'secret'));
    client.setQueryData(['deals', 'detail', 7], { id: 7, name: 'Harbor renewal' });
    supabase.renewals('refused');
    fakeApi({ 'GET /api/deals/7': reply(401, { detail: 'Sign in to continue' }) });

    await act(() => api.get('/deals/7').catch(() => undefined));
    await waitFor(() => expect(result.current.status).toBe('signed-out'));
    expect(result.current.message).toBe(SESSION_ENDED);
    expect(cached()).toBeUndefined();

    supabase.lifetime(3600);
    supabase.renewals('given');
    await act(() => result.current.signIn('maya@example.com', 'secret'));
    expect(result.current.message).toBeNull();
    await act(() => result.current.signOut());
    expect(result.current.message).toBeNull();
  });

  it('says nothing about a 401 that lands after signing out', async () => {
    localStorage.setItem(LOCAL_SESSION_KEY, 'robin@example.com');
    const { choose } = standIn();
    const { result } = renderSession(choose);
    await waitFor(() => expect(result.current.status).toBe('signed-in'));
    await act(() => result.current.signOut());
    fakeApi({ 'GET /api/deals/7': reply(401, { detail: 'Sign in to continue' }) });

    await act(() => api.get('/deals/7').catch(() => undefined));
    expect(result.current.message).toBeNull();
  });
});

describe('one sign-in after another (SI4)', () => {
  it('leaves the next person signed in when a 401 answers a request from before they signed in', async () => {
    localStorage.setItem(LOCAL_SESSION_KEY, 'robin@example.com');
    const { choose } = standIn();
    const { result } = renderSession(choose);
    await waitFor(() => expect(result.current.status).toBe('signed-in'));
    const held = heldReply();
    fakeApi({ 'GET /api/deals/7': () => held.promise });
    const asked = api.get('/deals/7').catch((error: unknown) => error);
    await act(() => result.current.signOut());
    await act(() => result.current.signIn('tess@example.com', 'stand-in'));

    held.answer(reply(401, { detail: 'Sign in to continue' }));
    await act(async () => void (await asked));
    expect(result.current.status).toBe('signed-in');
    expect(result.current.message).toBeNull();
    expect(localStorage.getItem(LOCAL_SESSION_KEY)).toBe('tess@example.com');
  });
});

describe("a sign-in service that doesn't answer (concern 20)", () => {
  it('is neither signed in nor out until it answers, and drops nothing meanwhile', async () => {
    const { choose, tell, subscribed } = toldSession();
    const { result, cached } = renderSession(choose);
    await waitFor(() => expect(subscribed()).toBe(true));
    tell('unreachable');
    expect(result.current.status).toBe('unreachable');
    expect(result.current.message).toBeNull();
    expect(cached()).toBeDefined();
    tell('signed-in');
    expect(result.current.status).toBe('signed-in');
  });
});

describe("the built app's session", () => {
  it("loads Supabase's address and key from the backend, then signs in through Supabase", async () => {
    const requests = fakeApi({ 'GET /api/config': CONFIG });
    const makeAuth = vi.fn(() => supabase.client());
    const choose = () => builtSession(makeAuth);
    const { result } = renderSession(choose);
    await waitFor(() => expect(result.current.status).toBe('signed-out'));
    expect(makeAuth).toHaveBeenCalledWith(CONFIG.supabase_url, CONFIG.supabase_publishable_key);
    expect(result.current.prefill).toBeUndefined();
    expect(requests[0].path).toBe('/api/config');

    await act(() => result.current.signIn('maya@example.com', 'secret'));
    expect(result.current.status).toBe('signed-in');
  });

  it('asks again while the backend is unreachable', async () => {
    let up = false;
    fakeApi({
      'GET /api/config': () => {
        if (!up) throw new TypeError('Failed to fetch');
        return CONFIG;
      },
    });
    const choose = () => builtSession(() => supabase.client());
    const { result } = renderSession(choose, 10);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(result.current.status).toBe('loading');
    up = true;
    await waitFor(() => expect(result.current.status).toBe('signed-out'));
  });

  it("won't start without Supabase's address and key", async () => {
    fakeApi({ 'GET /api/config': { supabase_url: null, supabase_publishable_key: null } });
    await expect(builtSession(() => supabase.client())).rejects.toThrow("didn't give Supabase's address and key");
  });

  it('is the stand-in under the dev server and in the tests', async () => {
    expect((await chooseSession()).prefill?.email).toBe('robin@example.com');
  });

  it('needs a provider', () => {
    expect(() => renderHook(() => useSession())).toThrow('useSession needs a SessionProvider');
  });
});
