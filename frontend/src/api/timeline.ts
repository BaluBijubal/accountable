import { useInfiniteQuery, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { api, query } from './client';
import { keys, type TimelineKind } from './keys';
import type { Activity, TimelinePage } from './types';

const PAGE = 50;

/** A record's timeline, 50 entries at a time, newest first (AC2, AC6). */
export function useTimeline(kind: TimelineKind, id: number, enabled = true) {
  return useInfiniteQuery({
    enabled,
    queryKey: keys.timeline(kind, id),
    queryFn: ({ pageParam }) => api.get<TimelinePage>(`/${kind}/${id}/timeline${query({ offset: pageParam || null })}`),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.has_more ? pages.length * PAGE : undefined),
  });
}

type Timeline = InfiniteData<TimelinePage, number>;

/** Change every cached timeline. */
export function updateTimelines(qc: QueryClient, change: (items: Activity[]) => Activity[]) {
  qc.setQueriesData<Timeline>({ queryKey: keys.timelines }, (data) =>
    data ? { ...data, pages: data.pages.map((page) => ({ ...page, items: change(page.items) })) } : data,
  );
}

/** Put a new entry at the top of one timeline. */
export function prependToTimeline(qc: QueryClient, kind: TimelineKind, id: number, entry: Activity) {
  qc.setQueryData<Timeline>(keys.timeline(kind, id), (data) =>
    data && data.pages.length
      ? { ...data, pages: [{ ...data.pages[0], items: [entry, ...data.pages[0].items] }, ...data.pages.slice(1)] }
      : data,
  );
}
