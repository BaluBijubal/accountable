import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api/client';
import { makeQueryClient } from '../api/queryClient';
import { reportBackendUp } from '../lib/useBackendStatus';
import { fakeApi, reply } from '../test/fakeApi';
import { LOCAL_SESSION_KEY, localSession } from './localSession';
import type { SessionSource } from './session';
import { builtSession, chooseSession, SESSION_ENDED, SessionProvider, useSession } from './SessionProvider';
import { supabaseSession, type AuthClient } from './supabaseSession';

const CONFIG = { supabase_url: 'https://project.supabase.example', supabase_publishable_key: 'sb_publishable_example' };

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

/**
 * A stand-in for Supabase's auth client that signs anyone in. `end` does what Supabase's does when
 * renewing the token is refused: it ends the session itself.
 */
function fakeAuth(): AuthClient & { end(): void } {
  let session: { access_token: string } | null = null;
  const listeners = new Set<(event: string, s: typeof session) => void>();
  return {
    end: () => {
      session = null;
      listeners.forEach((listener) => listener('SIGNED_OUT', session));
    },
    getSession: async () => ({ data: { session }, error: null }),
    signInWithPassword: async () => {
      session = { access_token: 'supabase-token' };
      listeners.forEach((listener) => listener('SIGNED_IN', session));
      return { error: null };
    },
    signOut: async () => {
      session = null;
      listeners.forEach((listener) => listener('SIGNED_OUT', session));
    },
    onAuthStateChange: (callback) => {
      listeners.add(callback);
      callback('INITIAL_SESSION', session);
      return { data: { subscription: { unsubscribe: () => listeners.delete(callback) } } };
    },
  };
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
    const auth = fakeAuth();
    const source = supabaseSession(auth);
    const { result, client, cached } = renderSession(() => Promise.resolve(source));
    await waitFor(() => expect(result.current.status).toBe('signed-out'));
    await act(() => result.current.signIn('maya@example.com', 'secret'));
    client.setQueryData(['deals', 'detail', 7], { id: 7, name: 'Harbor renewal' });

    act(() => auth.end());
    expect(result.current.status).toBe('signed-out');
    expect(result.current.message).toBe(SESSION_ENDED);
    expect(cached()).toBeUndefined();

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

describe("the built app's session", () => {
  it("loads Supabase's address and key from the backend, then signs in through Supabase", async () => {
    const requests = fakeApi({ 'GET /api/config': CONFIG });
    const makeAuth = vi.fn(fakeAuth);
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
    const choose = () => builtSession(fakeAuth);
    const { result } = renderSession(choose, 10);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(result.current.status).toBe('loading');
    up = true;
    await waitFor(() => expect(result.current.status).toBe('signed-out'));
  });

  it("won't start without Supabase's address and key", async () => {
    fakeApi({ 'GET /api/config': { supabase_url: null, supabase_publishable_key: null } });
    await expect(builtSession(fakeAuth)).rejects.toThrow("didn't give Supabase's address and key");
  });

  it('is the stand-in under the dev server and in the tests', async () => {
    expect((await chooseSession()).prefill?.email).toBe('robin@example.com');
  });

  it('needs a provider', () => {
    expect(() => renderHook(() => useSession())).toThrow('useSession needs a SessionProvider');
  });
});
