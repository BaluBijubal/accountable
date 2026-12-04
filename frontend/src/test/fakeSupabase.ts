import { vi } from 'vitest';
import { supabaseAuth } from '../auth/supabaseSession';

/**
 * Supabase Auth's side of the network, for tests of the built app's session. Supabase's own client
 * runs as it does in the browser, keeping its session in local storage and talking to other tabs,
 * and only what it would send to Supabase is answered here, so no test reaches Supabase (Risk 10).
 *
 * Each call is a project of its own, unless given another's address, as a second tab of the same
 * Accountable would be. Tokens are plain text naming the person, their name as it was when the
 * token was made, and a number, so a test can tell a renewed token from the one before.
 */

type Person = { password: string; displayName?: string };

const KEY = 'sb_publishable_example';
let projects = 0;

function reply(status: number, body?: unknown) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'X-Supabase-Api-Version': '2024-01-01' },
  });
}

const seconds = () => Math.floor(Date.now() / 1000);

export function fakeSupabase(url = `https://project-${++projects}.supabase.example`) {
  const people = new Map<string, Person>([['maya@example.com', { password: 'secret', displayName: 'Maya Chen' }]]);
  const refreshTokens = new Map<string, string>();
  let issued = 0;
  // Null while Supabase answers. Otherwise 0 for no answer at all, or the status of every reply.
  let outage: number | null = null;
  let renewals: 'given' | 'refused' = 'given';
  let lifetime = 3600;

  const sessionFor = (email: string, expiresIn = lifetime) => {
    issued += 1;
    const name = people.get(email)?.displayName ?? email;
    const refreshToken = `refresh-${issued}`;
    refreshTokens.set(refreshToken, email);
    return {
      access_token: `token ${issued} for ${name}`,
      refresh_token: refreshToken,
      token_type: 'bearer',
      expires_in: expiresIn,
      expires_at: seconds() + expiresIn,
      user: {
        id: `id-${email}`,
        aud: 'authenticated',
        role: 'authenticated',
        email,
        app_metadata: {},
        user_metadata: {},
      },
    };
  };

  const answer = (path: string, body: Record<string, string>) => {
    if (path.endsWith('/token?grant_type=password')) {
      const person = people.get(body.email);
      if (person?.password !== body.password) {
        return reply(400, { code: 'invalid_credentials', message: 'Invalid login credentials' });
      }
      return reply(200, sessionFor(body.email));
    }
    if (path.endsWith('/token?grant_type=refresh_token')) {
      const email = refreshTokens.get(body.refresh_token);
      if (renewals === 'refused' || email === undefined) {
        return reply(400, {
          code: 'refresh_token_not_found',
          message: 'Invalid Refresh Token: Refresh Token Not Found',
        });
      }
      return reply(200, sessionFor(email));
    }
    if (path.includes('/logout')) return reply(204);
    return reply(404, { message: `No fake route for ${path}` });
  };

  const network = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    if (outage === 0) throw new TypeError('Failed to fetch');
    if (outage !== null) return reply(outage, { message: 'Supabase is having trouble' });
    const path = String(input).replace(`${url}/auth/v1`, '');
    return answer(path, typeof init.body === 'string' ? JSON.parse(init.body) : {});
  });

  const clients: ReturnType<typeof supabaseAuth>[] = [];
  // Where Supabase's client keeps the session: named after the project, as it names it.
  const storageKey = `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;

  return {
    url,
    network,
    /** Supabase's client for the project, as a tab of the built app makes it. */
    client() {
      const auth = supabaseAuth(url, KEY, network);
      clients.push(auth);
      return auth;
    },
    /** The paths the clients asked for, such as "/token?grant_type=refresh_token". */
    asked: () => network.mock.calls.map(([input]) => String(input).replace(`${url}/auth/v1`, '')),
    /** Supabase gives no answer at all (0), or answers every request with `status`, until called with null. */
    outage: (status: number | null) => (outage = status),
    /** Whether Supabase renews tokens, or refuses, as for a person removed there. */
    renewals: (how: 'given' | 'refused') => (renewals = how),
    /** How many seconds the tokens it gives from now on last. */
    lifetime: (secondsToLast: number) => (lifetime = secondsToLast),
    /** The person's display name changes in Supabase's dashboard. */
    rename: (email: string, displayName: string) => people.set(email, { ...people.get(email)!, displayName }),
    /**
     * A session kept in local storage from an earlier visit, as the person's browser would have it,
     * with `secondsLeft` before its token runs out: below zero, it has run out.
     */
    keptSession(email: string, secondsLeft: number) {
      localStorage.setItem(storageKey, JSON.stringify(sessionFor(email, secondsLeft)));
    },
    /** Whether this browser still keeps a session for the project. */
    kept: () => localStorage.getItem(storageKey) !== null,
    /** Stops each client's timers and closes its line to other tabs, so nothing outlives the test. */
    close() {
      for (const auth of clients) {
        void auth.stopAutoRefresh();
        (auth as unknown as { broadcastChannel: BroadcastChannel | null }).broadcastChannel?.close();
      }
    },
  };
}
