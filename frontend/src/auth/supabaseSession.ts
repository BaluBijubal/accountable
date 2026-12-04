/**
 * The built app's session, through Supabase's JavaScript client, for Auth only (SI2, SI4). The
 * client keeps the session in local storage, renews the token before it runs out and tells the
 * other tabs when it changes. If Supabase refuses to renew it, such as for a person removed there,
 * the client ends the session itself, and listeners hear that it ended (SI5).
 *
 * It's built around an auth client passed in, so the tests pass a stand-in for Supabase's and
 * never reach it.
 */
import { createClient } from '@supabase/supabase-js';
import { ApiError } from '../api/client';
import type { SessionSource, SignInResult } from './session';

type Session = { access_token: string } | null;

const UNREACHABLE = "Accountable can't reach its sign-in service. Try again in a minute.";

/** The error Supabase's client gives when Supabase didn't answer, or answered that it's down for now. */
const NO_ANSWER = 'AuthRetryableFetchError';

/**
 * Set in local storage when the person signs out, in any tab, and cleared when they sign in, so
 * every tab can tell their signing out from Supabase's client ending the session itself.
 */
const SIGNED_OUT_KEY = 'accountable-signed-out';

/** The part of Supabase's auth client this file uses. */
export interface AuthClient {
  getSession(): Promise<{ data: { session: Session }; error: { name?: string; message?: string } | null }>;
  signInWithPassword(credentials: { email: string; password: string }): Promise<{
    error: { status?: number } | null;
  }>;
  signOut(options: { scope: 'local' }): Promise<unknown>;
  onAuthStateChange(callback: (event: string, session: Session) => void): {
    data: { subscription: { unsubscribe(): void } };
  };
}

/** Supabase's auth client for the project, from `GET /api/config`. */
export function supabaseAuth(url: string, publishableKey: string): AuthClient {
  return createClient(url, publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  }).auth;
}

/**
 * A wrong email or password is a 400 from Supabase, and so is an address it can't read. No reply
 * at all, or a server error, means it couldn't be reached.
 */
function resultOf(error: { status?: number } | null): SignInResult {
  if (error === null) return 'ok';
  const status = error.status ?? 0;
  return status >= 400 && status < 500 && status !== 429 ? 'wrong' : 'unreachable';
}

export function supabaseSession(auth: AuthClient, storage: Storage = window.localStorage): SessionSource {
  const listeners = new Set<(signedIn: boolean, ended: boolean) => void>();
  let latest: { signedIn: boolean; ended: boolean } | null = null;

  // Whether the session ended without the person signing out, in this tab or another. It stays
  // so until there's a session again.
  const ended = (event: string, session: Session) => {
    if (session !== null) return false;
    if (event === 'SIGNED_OUT') return storage.getItem(SIGNED_OUT_KEY) === null;
    return latest?.ended ?? false;
  };

  // Heard from the start, so a session the client ends as it starts, renewing a token that ran
  // out while the browser was closed, isn't missed by a listener that comes later.
  auth.onAuthStateChange((event, session) => {
    const now = { signedIn: session !== null, ended: ended(event, session) };
    latest = now;
    listeners.forEach((listener) => listener(now.signedIn, now.ended));
  });

  return {
    token: async () => {
      let answer: Awaited<ReturnType<AuthClient['getSession']>>;
      try {
        answer = await auth.getSession();
      } catch {
        return null;
      }
      // The token ran out and renewing it failed for want of an answer from Supabase. Its client
      // keeps the session to try again, so this isn't signing out: the request fails with a
      // message instead (concern 20). If Supabase refused to renew it, the session has ended and
      // the client has said so (SI5), so the request goes without a token.
      if (answer.data.session === null && answer.error?.name === NO_ANSWER) throw new ApiError(503, UNREACHABLE);
      return answer.data.session?.access_token ?? null;
    },
    signIn: async (email, password) => {
      try {
        const { error } = await auth.signInWithPassword({ email: email.trim(), password });
        const result = resultOf(error);
        if (result === 'ok') storage.removeItem(SIGNED_OUT_KEY);
        return result;
      } catch {
        return 'unreachable';
      }
    },
    signOut: async () => {
      storage.setItem(SIGNED_OUT_KEY, 'yes');
      // "local" ends this browser's session only, not the person's sessions on other devices.
      await auth.signOut({ scope: 'local' }).catch(() => undefined);
    },
    subscribe: (listener) => {
      listeners.add(listener);
      if (latest !== null) listener(latest.signedIn, latest.ended);
      return () => listeners.delete(listener);
    },
  };
}
