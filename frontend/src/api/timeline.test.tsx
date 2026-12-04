import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider, type InfiniteData } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { fakeApi } from '../test/fakeApi';
import { ApiError } from './client';
import { keys } from './keys';
import { makeQueryClient } from './queryClient';
import { prependToTimeline, updateTimelines, useTimeline } from './timeline';
import type { Activity, TimelinePage } from './types';

function entry(id: number): Activity {
  return {
    id,
    type: 'call',
    kind: 'logged',
    description: `Call ${id}`,
    occurred_at: '2026-11-30T17:00:00Z',
    follow_up_date: null,
    done: false,
    contact_id: null,
    deal_id: 3,
    record: { kind: 'deal', id: 3, name: 'Harbor renewal' },
    added_by: 'Robin Voss',
    created_at: '2026-11-30T17:00:00Z',
    updated_at: '2026-11-30T17:00:00Z',
  };
}

/** Entries `from` to `to`, newest first as the server sends them. */
function page(from: number, to: number, has_more: boolean): TimelinePage {
  const items: Activity[] = [];
  for (let id = from; id <= to; id++) items.push(entry(id));
  return { items, has_more };
}

function cachedTimeline(...pages: TimelinePage[]): InfiniteData<TimelinePage, number> {
  return { pages, pageParams: pages.map((_, i) => i * 50) };
}

function setup() {
  const client = makeQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}

const ids = (data: InfiniteData<TimelinePage, unknown> | undefined) => data?.pages.map((p) => p.items.map((a) => a.id));

describe("a record's timeline (AC2, AC6)", () => {
  it('fetches 50 entries at a time until there are no more', async () => {
    const requests = fakeApi({
      'GET /api/deals/3/timeline': page(1, 50, true),
      'GET /api/deals/3/timeline?offset=50': page(51, 100, true),
      'GET /api/deals/3/timeline?offset=100': page(101, 120, false),
    });
    const { wrapper } = setup();
    const { result } = renderHook(() => useTimeline('deals', 3), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.hasNextPage).toBe(true);
    await act(() => result.current.fetchNextPage());
    await act(() => result.current.fetchNextPage());

    await waitFor(() => expect(result.current.data?.pages).toHaveLength(3));
    expect(result.current.data?.pages[2].items.at(-1)?.id).toBe(120);
    expect(result.current.hasNextPage).toBe(false);
    expect(requests.map((r) => r.path)).toEqual([
      '/api/deals/3/timeline',
      '/api/deals/3/timeline?offset=50',
      '/api/deals/3/timeline?offset=100',
    ]);
  });

  it('asks for nothing until it is enabled', async () => {
    const requests = fakeApi({ 'GET /api/contacts/5/timeline': page(1, 2, false) });
    const { wrapper } = setup();
    const { result, rerender } = renderHook(({ enabled }) => useTimeline('contacts', 5, enabled), {
      wrapper,
      initialProps: { enabled: false },
    });
    expect(result.current.fetchStatus).toBe('idle');
    expect(requests).toHaveLength(0);

    rerender({ enabled: true });
    await waitFor(() => expect(ids(result.current.data)).toEqual([[1, 2]]));
  });
});

describe('changing cached timelines', () => {
  it('puts a new entry at the top of the first page only', () => {
    const { client } = setup();
    client.setQueryData(keys.timeline('deals', 3), cachedTimeline(page(1, 2, true), page(3, 3, false)));
    client.setQueryData(keys.timeline('contacts', 5), cachedTimeline(page(7, 7, false)));

    prependToTimeline(client, 'deals', 3, entry(-1));
    expect(ids(client.getQueryData(keys.timeline('deals', 3)))).toEqual([[-1, 1, 2], [3]]);
    expect(ids(client.getQueryData(keys.timeline('contacts', 5)))).toEqual([[7]]);
  });

  it('leaves a timeline that is not loaded, or has no pages, as it is', () => {
    const { client } = setup();
    client.setQueryData(keys.timeline('contacts', 5), cachedTimeline());

    prependToTimeline(client, 'deals', 3, entry(-1));
    prependToTimeline(client, 'contacts', 5, entry(-2));
    expect(client.getQueryData(keys.timeline('deals', 3))).toBeUndefined();
    expect(ids(client.getQueryData(keys.timeline('contacts', 5)))).toEqual([]);
  });

  it('changes every cached timeline, on every page', async () => {
    const { client } = setup();
    client.setQueryData(keys.timeline('deals', 3), cachedTimeline(page(1, 2, true), page(3, 4, false)));
    client.setQueryData(keys.timeline('contacts', 5), cachedTimeline(page(2, 3, false)));
    // A timeline whose fetch failed holds no data to change.
    await client.prefetchQuery({
      queryKey: keys.timeline('organizations', 1),
      queryFn: () => Promise.reject(new ApiError(404, 'Organization not found')),
    });

    updateTimelines(client, (items) => items.filter((a) => a.id % 2 === 1));
    expect(ids(client.getQueryData(keys.timeline('deals', 3)))).toEqual([[1], [3]]);
    expect(ids(client.getQueryData(keys.timeline('contacts', 5)))).toEqual([[3]]);
    expect(client.getQueryData(keys.timeline('organizations', 1))).toBeUndefined();
  });
});
