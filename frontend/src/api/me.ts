import { useQuery } from '@tanstack/react-query';
import { api } from './client';
import { keys } from './keys';
import type { Me } from './types';

/**
 * The signed-in person, for the menu. Asking also brings their name and email up to date on the
 * backend, so a name changed in Supabase shows from the next time they open Accountable (PE1).
 */
export function useMe() {
  return useQuery({ queryKey: keys.me, queryFn: () => api.get<Me>('/me') });
}
