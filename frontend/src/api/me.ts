import { useQuery } from '@tanstack/react-query';
import { api } from './client';
import { keys } from './keys';
import type { Me } from './types';

/** How often to ask again while the backend can't say who is signed in, as when its database is out of reach. */
export const ASK_AGAIN_EVERY = 10_000;

/**
 * The signed-in person, for the menu. Asking also brings their name and email up to date on the
 * backend, so a name changed in Supabase shows from the next time they open Accountable (PE1).
 */
export function useMe() {
  return useQuery({
    queryKey: keys.me,
    queryFn: () => api.get<Me>('/me'),
    refetchInterval: (query) => (query.state.status === 'error' ? ASK_AGAIN_EVERY : false),
  });
}
