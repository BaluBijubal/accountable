/**
 * Holds the session for the whole app (SI1, SI4, SI5). It picks the kind: the stand-in under the
 * dev server, Supabase's in the built app, which loads `GET /api/config` first. It hands every
 * request its token, ends the session on a 401, shows SI5's message when a session ends without
 * the person signing out, and drops TanStack Query's cache whenever the session ends, here or in
 * another tab.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, connectSession } from '../api/client';
import type { AppConfig } from '../api/types';
import type { Prefill, SessionSource, SessionStatus, SignInResult } from './session';
import { supabaseAuth, supabaseSession, type AuthClient } from './supabaseSession';

export const SESSION_ENDED = 'Your session has ended. Sign in again.';

export type SessionValue = {
  status: SessionStatus;
  signIn(email: string, password: string): Promise<SignInResult>;
  signOut(): Promise<void>;
  /** Why the sign-in screen shows, when the person didn't sign out themselves (SI5). */
  message: string | null;
  /** What the sign-in screen starts filled in with, in local mode only (SI6). */
  prefill?: Prefill;
};

export const SessionContext = createContext<SessionValue | null>(null);

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (value === null) throw new Error('useSession needs a SessionProvider around it');
  return value;
}

/** The built app's session: Supabase's, with the address and key from `GET /api/config`. */
export async function builtSession(
  makeAuth: (url: string, publishableKey: string) => AuthClient = supabaseAuth,
): Promise<SessionSource> {
  const config = await api.get<AppConfig>('/config');
  if (!config.supabase_url || !config.supabase_publishable_key) {
    throw new Error("The backend didn't give Supabase's address and key");
  }
  return supabaseSession(makeAuth(config.supabase_url, config.supabase_publishable_key));
}

/**
 * The stand-in under the dev server, Supabase's in the built app. The condition is
 * `import.meta.env.DEV` itself, so the build drops the stand-in's import (concern 26).
 */
export async function chooseSession(): Promise<SessionSource> {
  if (import.meta.env.DEV) {
    const { localSession } = await import('./localSession');
    return localSession();
  }
  return builtSession();
}

type Props = {
  children: ReactNode;
  /** Makes the session. Keep it the same function from one render to the next. */
  choose?: () => Promise<SessionSource>;
  /** How long to wait before asking again, when the backend can't be reached. */
  retryEvery?: number;
};

export function SessionProvider({ children, choose = chooseSession, retryEvery = 3000 }: Props) {
  const queryClient = useQueryClient();
  const [source, setSource] = useState<SessionSource | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // Read by the 401 handler, which runs outside React.
  const signedInNow = useRef(false);

  // Make the session. If the backend can't be reached, its notice shows and this asks again.
  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;
    const attempt = () =>
      choose().then(
        (made) => !stopped && setSource(made),
        () => {
          if (!stopped) timer = window.setTimeout(attempt, retryEvery);
        },
      );
    void attempt();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [choose, retryEvery]);

  // Follow the session, in this tab and the others (SI4). One that ended without the person
  // signing out shows SI5's message.
  useEffect(() => {
    if (source === null) return;
    return source.subscribe((now, ended) => {
      signedInNow.current = now;
      if (ended) setMessage(SESSION_ENDED);
      setSignedIn(now);
    });
  }, [source]);

  // Every request carries the token. A 401 ends the session with SI5's message.
  useEffect(() => {
    if (source === null) return;
    return connectSession({
      token: () => source.token(),
      onSignedOut: () => {
        if (!signedInNow.current) return;
        signedInNow.current = false;
        setMessage(SESSION_ENDED);
        setSignedIn(false);
        void source.signOut();
      },
    });
  }, [source]);

  // Signed out, the data the browser kept goes, once the screens that showed it have gone (SI4).
  useEffect(() => {
    if (signedIn === false) queryClient.clear();
  }, [signedIn, queryClient]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<SignInResult> => {
      if (source === null) return 'unreachable';
      // Nothing from an earlier session reaches this one, not even a save that failed late.
      queryClient.clear();
      const result = await source.signIn(email, password);
      if (result === 'ok') {
        signedInNow.current = true;
        setMessage(null);
        setSignedIn(true);
      }
      return result;
    },
    [source, queryClient],
  );

  const signOut = useCallback(async () => {
    signedInNow.current = false;
    setMessage(null);
    setSignedIn(false);
    await source?.signOut();
  }, [source]);

  const status: SessionStatus =
    source === null || signedIn === null ? 'loading' : signedIn ? 'signed-in' : 'signed-out';
  const prefill = source?.prefill;
  const value = useMemo(
    () => ({ status, signIn, signOut, message, prefill }),
    [status, signIn, signOut, message, prefill],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
