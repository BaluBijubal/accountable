/**
 * The built app's session, through Supabase's JavaScript client, for Auth only (SI2, SI4). The
 * client keeps the session in local storage, renews the token before it runs out and tells the
 * other tabs when it changes. If Supabase refuses to renew it, such as for a person removed there,
 * the client ends the session itself, and listeners hear that it ended (SI5).
 *
 * It's built around an auth client passed in. The tests pass Supabase's own, with the network
 * beneath it faked, so they never reach Supabase.
 */
import { createClient } from '@supabase/supabase-js';
import { ApiError } from '../api/client';
import type { SessionSource, SessionState, SignInResult } from './session';

type Session = { access_token: string } | null;

type AuthError = { name?: string; message?: string; status?: number } | null;

const UNREACHABLE = "Accountable can't reach its sign-in service. Try again in a minute.";

/** The error Supabase's client gives when Supabase didn't answer, or answered that it's down for now. */
const NO_ANSWER = 'AuthRetryableFetchError';

/**
 * Set in local storage when the person signs out, in any tab, and cleared when they sign in, so
 * every tab can tell their signing out from Supabase's client ending the session itself.
 */
const SIGNED_OUT_KEY = 'accountable-signed-out';

/** How long requests wait, as Accountable opens, for the token kept from the last visit to be renewed. */
const RENEWAL_WAIT = 5000;

/** The part of Supabase's auth client this file uses. */
export interface AuthClient {
  getSession(): Promise<{ data: { session: Session }; error: AuthError }>;
  refreshSession(): Promise<{ data: { session: Session }; error: AuthError }>;
  signInWithPassword(credentials: { email: string; password: string }): Promise<{ error: AuthError }>;
  signOut(options: { scope: 'local' }): Promise<unknown>;
  onAuthStateChange(callback: (event: string, session: Session) => void): {
    data: { subscription: { unsubscribe(): void } };
  };
}

/**
 * Supabase's auth client for the project, from `GET /api/config`. The tests pass the network it
 * talks to Supabase through.
 */
export function supabaseAuth(url: string, publishableKey: string, network?: typeof fetch) {
  return createClient(url, publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    global: network ? { fetch: network } : {},
  }).auth;
}

/**
 * A wrong email or password is a 400 from Supabase, and so is an address it can't read. No reply
 * at all, or a server error, means it couldn't be reached.
 */
function resultOf(error: AuthError): SignInResult {
  if (error === null) return 'ok';
  const status = error.status ?? 0;
  return status >= 400 && status < 500 && status !== 429 ? 'wrong' : 'unreachable';
}

/** Local storage that may refuse a write, as when it's full: the marker is a help, not a must. */
function mark(storage: Storage, signedOut: boolean) {
  try {
    if (signedOut) storage.setItem(SIGNED_OUT_KEY, 'yes');
    else storage.removeItem(SIGNED_OUT_KEY);
  } catch {
    // Another tab may then show SI5's message after the person signs out. Nothing more.
  }
}

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

export function supabaseSession(
  auth: AuthClient,
  storage: Storage = window.localStorage,
  retryEvery = 3000,
): SessionSource {
  const listeners = new Set<(state: SessionState) => void>();
  let latest: SessionState | null = null;
  // The person signed out in this tab, in case local storage refused the marker.
  let signedOutHere = false;
  let retry: number | undefined;

  // Only changes: Supabase's client says the same thing more than once, such as on each renewal.
  const tell = (state: SessionState) => {
    if (state === latest) return;
    latest = state;
    listeners.forEach((listener) => listener(state));
  };

  const stateOf = (event: string, session: Session): SessionState => {
    if (session !== null) return 'signed-in';
    if (event === 'SIGNED_OUT')
      return signedOutHere || storage.getItem(SIGNED_OUT_KEY) !== null ? 'signed-out' : 'ended';
    return latest === 'ended' ? 'ended' : 'signed-out';
  };

  // As it starts, Supabase's client says there's no session both when there's none and when
  // renewing a token that ran out while the browser was closed got no answer from Supabase. It
  // keeps the session in the second case, so that's asked again until Supabase answers, rather
  // than asking a returning person for their password (concern 20).
  const settle = async () => {
    const answer = await auth.getSession().catch(() => null);
    const session = answer?.data.session ?? null;
    if (session === null && answer?.error?.name === NO_ANSWER) {
      tell('unreachable');
      retry = window.setTimeout(() => void settle(), retryEvery);
    } else tell(stateOf('INITIAL_SESSION', session));
  };

  // Heard from the start, so a session the client ends as it starts, renewing a token that ran
  // out while the browser was closed, isn't missed by a listener that comes later.
  auth.onAuthStateChange((event, session) => {
    window.clearTimeout(retry);
    if (session !== null) signedOutHere = false;
    if (event === 'INITIAL_SESSION' && session === null) void settle();
    else tell(stateOf(event, session));
  });

  // The token kept from the last visit carries the person's name as it was then. A new one carries
  // it as it is in Supabase now, so a changed name shows from this visit on (PE1). Requests wait
  // for it, but not for long when Supabase doesn't answer: the kept token still works.
  const renewal = auth
    .getSession()
    .then(({ data }) => (data.session === null ? undefined : auth.refreshSession()))
    .catch(() => undefined);
  const renewed = Promise.race([renewal, wait(RENEWAL_WAIT)]);

  return {
    token: async () => {
      await renewed;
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
        if (result === 'ok') mark(storage, false);
        return result;
      } catch {
        return 'unreachable';
      }
    },
    signOut: async () => {
      signedOutHere = true;
      mark(storage, true);
      // "local" ends this browser's session only, not the person's sessions on other devices.
      await auth.signOut({ scope: 'local' }).catch(() => undefined);
    },
    subscribe: (listener) => {
      listeners.add(listener);
      if (latest !== null) listener(latest);
      return () => listeners.delete(listener);
    },
  };
}
