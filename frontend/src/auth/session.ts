/**
 * The one interface both kinds of session share: the stand-in in local mode (`localSession.ts`)
 * and Supabase's in the built app (`supabaseSession.ts`). `SessionProvider.tsx` picks one.
 */

/** How a sign-in went: in, a wrong email or password, or the sign-in service couldn't be reached. */
export type SignInResult = 'ok' | 'wrong' | 'unreachable';

/**
 * Where a session stands:
 * - `signed-in`;
 * - `signed-out`: nobody has signed in, or the person signed out, in this tab or another;
 * - `ended`: it ended without the person signing out, such as when Supabase refused to renew it
 *   (SI5). It stays so until there's a session again;
 * - `unreachable`: whether there's a session can't be told yet, because the sign-in service didn't
 *   answer. It's asked again until it does (concern 20).
 */
export type SessionState = 'signed-in' | 'signed-out' | 'ended' | 'unreachable';

export type SessionStatus = 'loading' | 'signed-out' | 'signed-in' | 'unreachable';

/** What the sign-in screen starts filled in with. Only the stand-in has one (SI6). */
export type Prefill = { email: string; password: string };

export interface SessionSource {
  /** The current session's token for `Authorization: Bearer …`, or null when signed out. */
  token(): Promise<string | null>;
  signIn(email: string, password: string): Promise<SignInResult>;
  /** Ends the session in this browser, and so in every tab of it (SI4). */
  signOut(): Promise<void>;
  /**
   * Calls `listener` with where the session stands: once soon after subscribing, then whenever
   * that changes, in this tab or another. Returns the way to stop.
   */
  subscribe(listener: (state: SessionState) => void): () => void;
  prefill?: Prefill;
}
