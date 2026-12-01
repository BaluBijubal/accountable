/**
 * Keeps a table's search, sort, direction, page and status in the address, so a refresh or
 * Back keeps them (SH2, TB2 to TB6). Defaults are left out of the address.
 */
import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import type { TableParams } from '../api/keys';

export type TableDefaults = { sort: string; dir: 'asc' | 'desc' };

export function readTableParams(search: URLSearchParams, defaults: TableDefaults): TableParams {
  const page = Number.parseInt(search.get('page') ?? '1', 10);
  const dir = search.get('dir');
  return {
    q: search.get('q') ?? '',
    sort: search.get('sort') ?? defaults.sort,
    dir: dir === 'asc' || dir === 'desc' ? dir : defaults.dir,
    page: Number.isFinite(page) && page > 0 ? page : 1,
    status: search.get('status') ?? '',
  };
}

export function useTableParams(defaults: TableDefaults) {
  const [search, setSearch] = useSearchParams();
  const params = useMemo(() => readTableParams(search, defaults), [search, defaults]);

  const update = useCallback(
    (changes: Partial<TableParams>, replace = false) => {
      setSearch(
        (current) => {
          const next = new URLSearchParams(current);
          const merged = { ...readTableParams(current, defaults), ...changes };
          const write = (key: string, value: string, fallback: string) => {
            if (value === fallback || value === '') next.delete(key);
            else next.set(key, value);
          };
          write('q', merged.q, '');
          write('sort', merged.sort, defaults.sort);
          write('dir', merged.dir, defaults.dir);
          write('page', String(merged.page), '1');
          write('status', merged.status ?? '', '');
          return next;
        },
        { replace },
      );
    },
    [setSearch, defaults],
  );

  return {
    params,
    /** A new search goes back to page 1. Typing replaces the address rather than adding to the history. */
    setQuery: useCallback((q: string) => update({ q, page: 1 }, true), [update]),
    /** Clicking a heading sorts by it; clicking again reverses the order. */
    sortBy: useCallback(
      (column: string) =>
        update({
          sort: column,
          dir: params.sort === column ? (params.dir === 'asc' ? 'desc' : 'asc') : 'asc',
          page: 1,
        }),
      [update, params.sort, params.dir],
    ),
    setPage: useCallback((page: number) => update({ page }), [update]),
    setStatus: useCallback((status: string) => update({ status, page: 1 }), [update]),
  };
}

/** Each table's default sort (TB3): organizations and contacts by name, deals by close date. */
export const TABLE_DEFAULTS = {
  organizations: { sort: 'name', dir: 'asc' },
  contacts: { sort: 'name', dir: 'asc' },
  deals: { sort: 'close_date', dir: 'asc' },
} as const satisfies Record<string, TableDefaults>;
