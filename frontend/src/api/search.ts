import { useQuery } from '@tanstack/react-query';
import { useDebounced } from '../lib/useDebounced';
import { api, query } from './client';
import { keys } from './keys';
import type { SearchResults } from './types';

/** What the top bar's search found, with the text it was asked for. */
export type Answer = SearchResults & { q: string };

/**
 * The top bar's search (SH9). It asks 200ms after the last key, and never for text that's blank
 * once trimmed, which gives undefined at once. Each text keeps its own answer, so an answer for
 * older text never replaces a newer one. While the next answer is on its way the last one stays, so
 * the results don't blink between keys.
 */
export function useSearch(text: string): Answer | undefined {
  const trimmed = text.trim();
  const settled = useDebounced(trimmed, 200);
  const q = trimmed === '' ? '' : settled;
  const { data } = useQuery({
    queryKey: keys.search(q),
    queryFn: async (): Promise<Answer> => ({ q, ...(await api.get<SearchResults>(`/search${query({ q })}`)) }),
    enabled: q !== '',
    placeholderData: (previous) => (q === '' ? undefined : previous),
  });
  return q === '' ? undefined : data;
}
