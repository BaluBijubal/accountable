/**
 * The built app's session, through Supabase's JavaScript client, for Auth only (SI2, SI4). The
 * client keeps the session in local storage, renews the token before it runs out and tells the
 * other tabs when it changes.
 *
 * It's built around an auth client passed in, so the tests pass a stand-in for Supabase's and
 * never reach it.
 */
import { createClient } from '@supabase/supabase-js';
import { ApiError } from '../api/client';
import type { SessionSource, SignInResult } from './session';

type Session = { access_token: string } | null;

const UNREACHABLE = "Accountable can't reach its sign-in service. Try again in a minute.";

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

export function supabaseSession(auth: AuthClient): SessionSource {
  return {
    token: async () => {
      let answer: Awaited<ReturnType<AuthClient['getSession']>>;
      try {
        answer = await auth.getSession();
      } catch {
        return null;
      }
      // The token ran out and renewing it failed, such as with Supabase out of reach. Supabase's
      // client keeps the session to try again, so this isn't signing out: the request fails with a
      // message instead (concern 20). If Supabase refused the renewal, its client signs out itself.
      if (answer.data.session === null && answer.error) throw new ApiError(503, UNREACHABLE);
      return answer.data.session?.access_token ?? null;
    },
    signIn: async (email, password) => {
      try {
        const { error } = await auth.signInWithPassword({ email: email.trim(), password });
        return resultOf(error);
      } catch {
        return 'unreachable';
      }
    },
    signOut: async () => {
      // "local" ends this browser's session only, not the person's sessions on other devices.
      await auth.signOut({ scope: 'local' }).catch(() => undefined);
    },
    subscribe: (listener) => {
      const { data } = auth.onAuthStateChange((_event, session) => listener(session !== null));
      return () => data.subscription.unsubscribe();
    },
  };
}
