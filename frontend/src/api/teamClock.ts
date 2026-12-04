import { useQuery } from '@tanstack/react-query';
import { api } from './client';
import { keys } from './keys';
import type { AppConfig } from './types';

/**
 * How many minutes the team's clock is ahead of UTC. Every time Accountable shows is the team's,
 * the backend's time zone (concern 23), so a form that starts at now starts at the team's now,
 * wherever this browser is. Until the backend says, this browser's own.
 */
export function useTeamUtcOffset(): number {
  const { data } = useQuery({ queryKey: keys.config, queryFn: () => api.get<AppConfig>('/config') });
  return data?.utc_offset ?? -new Date().getTimezoneOffset();
}
