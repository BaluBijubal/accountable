/**
 * The one interface both kinds of session share: the stand-in in local mode (`localSession.ts`)
 * and Supabase's in the built app (`supabaseSession.ts`). `SessionProvider.tsx` picks one.
 */

/** How a sign-in went: in, a wrong email or password, or the sign-in service couldn't be reached. */
export type SignInResult = 'ok' | 'wrong' | 'unreachable';

export type SessionStatus = 'loading' | 'signed-out' | 'signed-in';

/** What the sign-in screen starts filled in with. Only the stand-in has one (SI6). */
export type Prefill = { email: string; password: string };

export interface SessionSource {
  /** The current session's token for `Authorization: Bearer …`, or null when signed out. */
  token(): Promise<string | null>;
  signIn(email: string, password: string): Promise<SignInResult>;
  /** Ends the session in this browser, and so in every tab of it (SI4). */
  signOut(): Promise<void>;
  /**
   * Calls `listener` with whether there's a session: once soon after subscribing, then whenever
   * it changes, in this tab or another. `ended` is true when the session ended without the person
   * signing out, such as when Supabase refused to renew it (SI5). Returns the way to stop.
   */
  subscribe(listener: (signedIn: boolean, ended?: boolean) => void): () => void;
  prefill?: Prefill;
}
