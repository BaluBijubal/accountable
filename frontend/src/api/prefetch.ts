/**
 * Start fetching a section's data as soon as its rail link is pointed at, pressed or focused, so
 * the fetch runs while the screen is being drawn rather than after.
 */
import type { QueryClient } from '@tanstack/react-query';
import { readTableParams, TABLE_DEFAULTS } from '../lib/useTableParams';
import { api, query } from './client';
import { keys } from './keys';

const FRESH = 5_000;

export function prefetchSection(qc: QueryClient, to: string) {
  const table = (name: keyof typeof TABLE_DEFAULTS) => readTableParams(new URLSearchParams(), TABLE_DEFAULTS[name]);
  switch (to) {
    case '/':
      return qc.prefetchQuery({ queryKey: keys.dashboard, queryFn: () => api.get('/dashboard'), staleTime: FRESH });
    case '/pipeline':
      return qc.prefetchQuery({ queryKey: keys.pipeline, queryFn: () => api.get('/pipeline'), staleTime: FRESH });
    case '/organizations': {
      const p = table('organizations');
      return qc.prefetchQuery({
        queryKey: keys.organizationList(p),
        queryFn: () => api.get(`/organizations${query(p)}`),
        staleTime: FRESH,
      });
    }
    case '/contacts': {
      const p = table('contacts');
      return qc.prefetchQuery({
        queryKey: keys.contactList(p),
        queryFn: () => api.get(`/contacts${query(p)}`),
        staleTime: FRESH,
      });
    }
    case '/deals': {
      const p = table('deals');
      return qc.prefetchQuery({
        queryKey: keys.dealList(p),
        queryFn: () => api.get(`/deals${query(p)}`),
        staleTime: FRESH,
      });
    }
  }
}
