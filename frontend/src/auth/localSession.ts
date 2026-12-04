/**
 * The stand-in sign-in, for local mode only (SI6). It checks no password and never reaches
 * Supabase: it keeps the email in local storage, and its token is `local:` and the email, which
 * the backend accepts only in local mode (concern 26).
 *
 * `SessionProvider.tsx` imports this file only inside `import.meta.env.DEV`, so the build leaves
 * it out, and `vite.config.ts` fails any build that contains its storage key.
 */
import type { SessionSource, SessionState } from './session';

export const LOCAL_SESSION_KEY = 'accountable-local-session';

/** The first stand-in person, whom the sign-in screen starts filled in with. */
export const STAND_IN = { email: 'robin@example.com', password: 'stand-in' };

export function localSession(storage: Storage = window.localStorage): SessionSource {
  const listeners = new Set<(state: SessionState) => void>();
  const email = () => storage.getItem(LOCAL_SESSION_KEY);
  const state = (): SessionState => (email() === null ? 'signed-out' : 'signed-in');
  const tell = () => listeners.forEach((listener) => listener(state()));

  // Another tab signing in or out changes local storage, which this tab hears as a `storage` event.
  const onStorage = (event: StorageEvent) => {
    if (event.key === LOCAL_SESSION_KEY || event.key === null) tell();
  };

  return {
    prefill: STAND_IN,
    token: async () => {
      const stored = email();
      return stored === null ? null : `local:${stored}`;
    },
    signIn: async (typed) => {
      const address = typed.trim();
      // Any email signs in, but something without an @ isn't one, and the backend would refuse it.
      if (!address.includes('@')) return 'wrong';
      storage.setItem(LOCAL_SESSION_KEY, address);
      tell();
      return 'ok';
    },
    signOut: async () => {
      storage.removeItem(LOCAL_SESSION_KEY);
      tell();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      if (listeners.size === 1) window.addEventListener('storage', onStorage);
      queueMicrotask(() => listeners.has(listener) && listener(state()));
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) window.removeEventListener('storage', onStorage);
      };
    },
  };
}
