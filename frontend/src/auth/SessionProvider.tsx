/**
 * Holds the session for the whole app (SI1, SI4, SI5). It picks the kind: the stand-in under the
 * dev server, Supabase's in the built app, which loads `GET /api/config` first. Each sign-in
 * hands its requests its token, and a 401 to one of them ends the session, but a 401 to a request
 * from an earlier sign-in doesn't. It shows SI5's message when a session ends without the person
 * signing out, and drops TanStack Query's cache whenever the session ends, here or in another tab.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, currentSignIn, startSignIn, type SignIn } from '../api/client';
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
  const [status, setStatus] = useState<SessionStatus>('loading');
  const [message, setMessage] = useState<string | null>(null);
  // How to end the current sign-in's connection to requests, while there is one. Read outside
  // React, by the 401 handler.
  const endSignIn = useRef<(() => void) | null>(null);

  const finishSignIn = useCallback(() => {
    endSignIn.current?.();
    endSignIn.current = null;
  }, []);

  // A sign-in starts as the session becomes signed in, before anything is drawn for it, so every
  // request of the signed-in screens goes out under it. A 401 ends the session only if it answers
  // a request of the sign-in that's current: one from before the last sign-in changes nothing.
  const beginSignIn = useCallback(
    (from: SessionSource) => {
      if (endSignIn.current !== null) return;
      const signIn: SignIn = {
        token: () => from.token(),
        onSignedOut: () => {
          if (currentSignIn() !== signIn) return;
          finishSignIn();
          setMessage(SESSION_ENDED);
          setStatus('signed-out');
          void from.signOut();
        },
      };
      endSignIn.current = startSignIn(signIn);
    },
    [finishSignIn],
  );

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
    const stop = source.subscribe((state) => {
      if (state === 'signed-in') beginSignIn(source);
      else finishSignIn();
      if (state === 'ended') setMessage(SESSION_ENDED);
      setStatus(state === 'ended' ? 'signed-out' : state);
    });
    return () => {
      stop();
      finishSignIn();
    };
  }, [source, beginSignIn, finishSignIn]);

  // Signed out, the data the browser kept goes, once the screens that showed it have gone (SI4).
  useEffect(() => {
    if (status === 'signed-out') queryClient.clear();
  }, [status, queryClient]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<SignInResult> => {
      if (source === null) return 'unreachable';
      // Nothing from an earlier session reaches this one, not even a save that failed late.
      queryClient.clear();
      const result = await source.signIn(email, password);
      if (result === 'ok') {
        beginSignIn(source);
        setMessage(null);
        setStatus('signed-in');
      }
      return result;
    },
    [source, queryClient, beginSignIn],
  );

  const signOut = useCallback(async () => {
    finishSignIn();
    setMessage(null);
    setStatus('signed-out');
    await source?.signOut();
  }, [source, finishSignIn]);

  const prefill = source?.prefill;
  const value = useMemo(
    () => ({ status, signIn, signOut, message, prefill }),
    [status, signIn, signOut, message, prefill],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
