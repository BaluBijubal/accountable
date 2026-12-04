import { vi } from 'vitest';
import type { SessionValue } from '../auth/SessionProvider';

/** A session for a test: signed in unless told otherwise, with spies for signing in and out. */
export function fakeSession(overrides: Partial<SessionValue> = {}): SessionValue {
  return {
    status: 'signed-in',
    signIn: vi.fn(async () => 'ok' as const),
    signOut: vi.fn(async () => {}),
    message: null,
    ...overrides,
  };
}
