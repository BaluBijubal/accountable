import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { say, sayError } from '../components/Messages';
import { fakeApi, reply, type FakeRequest } from '../test/fakeApi';
import { useDeleteActivity, useEditActivity, useLogActivity, useTickFollowUp } from './activities';
import { keys, type TimelineKind } from './keys';
import { makeQueryClient } from './queryClient';
import type { Activity, Dashboard, FollowUp, RecentActivity, RecordRef, TimelinePage } from './types';

vi.mock('../components/Messages', () => ({ say: vi.fn(), sayError: vi.fn() }));

const harborRenewal: RecordRef = { kind: 'deal', id: 3, name: 'Harbor renewal' };
const mayaChen: RecordRef = { kind: 'contact', id: 5, name: 'Maya Chen' };

function activity(id: number, changes: Partial<Activity>): Activity {
  return {
    id,
    type: 'call',
    kind: 'logged',
    description: `Activity ${id}`,
    occurred_at: '2026-11-27T17:00:00Z',
    follow_up_date: null,
    done: false,
    contact_id: 5,
    deal_id: 3,
    record: harborRenewal,
    added_by: 'Robin Voss',
    created_at: '2026-11-27T17:00:00Z',
    updated_at: '2026-11-27T17:00:00Z',
    ...changes,
  };
}

// The call was logged on the deal with Maya, so it shows on both their timelines.
const call = activity(7, { description: 'Called about pricing', follow_up_date: '2026-11-28' });
const email = activity(8, {
  type: 'email',
  description: 'Sent the contract',
  follow_up_date: '2026-12-04',
  deal_id: null,
  record: mayaChen,
});
const note = activity(9, { type: 'note', description: 'Met at the trade show', deal_id: null, record: mayaChen });

const followUp = (a: Activity): FollowUp => ({
  id: a.id,
  description: a.description,
  follow_up_date: a.follow_up_date!,
  record: a.record,
});
const recent = (a: Activity): RecentActivity => ({
  id: a.id,
  type: a.type,
  kind: a.kind,
  description: a.description,
  occurred_at: a.occurred_at,
  record: a.record,
  added_by: a.added_by,
});

const won = { count: 0, revenue: 0 };
const dashboard: Dashboard = {
  open: { count: 0, value: 0, expected: 0, by_stage: [] },
  won_this_month: won,
  won_last_month: won,
  won_12_months: won,
  months: [],
  funnel: [],
  follow_ups: { overdue: [followUp(call)], upcoming: [followUp(email)] },
  recent: [recent(call), recent(email), recent(note)],
};

type Timeline = InfiniteData<TimelinePage, number>;
const timeline = (...items: Activity[]): Timeline => ({ pages: [{ items, has_more: false }], pageParams: [0] });

const dealTimeline = timeline(call);
const contactTimeline = timeline(call, email, note);

/** The deal's and Maya's timelines and the dashboard, all loaded. */
function setup() {
  const client = makeQueryClient();
  client.setQueryData(keys.timeline('deals', 3), dealTimeline);
  client.setQueryData(keys.timeline('contacts', 5), contactTimeline);
  client.setQueryData(keys.dashboard, dashboard);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}

const entries = (client: QueryClient, kind: TimelineKind, id: number) =>
  client.getQueryData<Timeline>(keys.timeline(kind, id))?.pages.flatMap((p) => p.items);
const entry = (client: QueryClient, kind: TimelineKind, id: number, activityId: number) =>
  entries(client, kind, id)?.find((a) => a.id === activityId);
const shownDashboard = (client: QueryClient) => client.getQueryData<Dashboard>(keys.dashboard);
const ids = (items: { id: number }[] | undefined) => items?.map((a) => a.id);

async function succeeds(result: { current: { isSuccess: boolean } }) {
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
}

async function fails(result: { current: { isError: boolean } }) {
  await waitFor(() => expect(result.current.isError).toBe(true));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 1, 12, 0));
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('logging an activity', () => {
  it("shows it at the top of the deal's timeline at once", async () => {
    const requests = fakeApi({ 'POST /api/activities': activity(20, {}) });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useLogActivity(), { wrapper });
    const body = {
      type: 'call',
      description: 'Agreed the price',
      occurred_at: '2026-12-01T18:00:00.000Z',
      follow_up_date: '2026-12-10',
      done: false,
      contact_id: 5,
      deal_id: 3,
    } as const;

    act(() => result.current.mutate({ body, record: harborRenewal }));
    await succeeds(result);

    expect(requests[0]).toMatchObject({ method: 'POST', path: '/api/activities', body });
    const logged = entries(client, 'deals', 3)![0];
    expect(logged.id).toBeLessThan(0);
    expect(logged).toMatchObject({ ...body, kind: 'logged', record: harborRenewal, added_by: null });
    expect(entries(client, 'deals', 3)).toHaveLength(2);
    expect(client.getQueryData(keys.timeline('contacts', 5))).toEqual(contactTimeline);
    expect(say).toHaveBeenCalledWith({ title: 'Activity logged.' });
    expect(client.getQueryState(keys.dashboard)?.isInvalidated).toBe(true);
  });

  it("fills in what the form left out, on a contact's timeline", async () => {
    fakeApi({ 'POST /api/activities': activity(20, {}) });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useLogActivity(), { wrapper });

    act(() =>
      result.current.mutate({
        body: { type: 'note', description: 'Left a voicemail', done: false },
        record: mayaChen,
      }),
    );
    await succeeds(result);

    expect(entries(client, 'contacts', 5)![0]).toMatchObject({
      type: 'note',
      description: 'Left a voicemail',
      occurred_at: '2026-12-01T20:00:00.000Z',
      follow_up_date: null,
      done: false,
      contact_id: null,
      deal_id: null,
      record: mayaChen,
    });
  });

  it('names the signed-in person as who added it, at once (PE3)', async () => {
    fakeApi({ 'POST /api/activities': activity(20, {}) });
    const { client, wrapper } = setup();
    client.setQueryData(keys.me, { name: 'Tess Marsh', email: 'tess@example.com' });
    const { result } = renderHook(() => useLogActivity(), { wrapper });

    act(() =>
      result.current.mutate({
        body: { type: 'email', description: 'Sent a quote', done: false },
        record: harborRenewal,
      }),
    );
    await succeeds(result);
    expect(entries(client, 'deals', 3)![0].added_by).toBe('Tess Marsh');
  });

  it("leaves a timeline that isn't loaded alone", async () => {
    fakeApi({ 'POST /api/activities': activity(20, {}) });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useLogActivity(), { wrapper });
    const pierExpansion: RecordRef = { kind: 'deal', id: 4, name: 'Pier 9 expansion' };

    act(() =>
      result.current.mutate({
        body: { type: 'email', description: 'Sent a quote', done: false, deal_id: 4 },
        record: pierExpansion,
      }),
    );
    await succeeds(result);
    expect(client.getQueryData(keys.timeline('deals', 4))).toBeUndefined();
  });

  it('puts the timeline back when logging fails (SH6)', async () => {
    fakeApi({
      'POST /api/activities': reply(422, { detail: [{ field: 'description', message: 'Enter a description' }] }),
    });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useLogActivity(), { wrapper });

    act(() => result.current.mutate({ body: { type: 'call', description: '', done: false }, record: harborRenewal }));
    await fails(result);

    expect(client.getQueryData(keys.timeline('deals', 3))).toEqual(dealTimeline);
    expect(sayError).toHaveBeenCalledWith("Couldn't log the activity. Enter a description");
  });
});

describe('editing an activity', () => {
  it('changes it on every timeline that shows it', async () => {
    const requests = fakeApi({ 'PATCH /api/activities/7': call });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useEditActivity(), { wrapper });

    act(() => result.current.mutate({ id: 7, body: { description: 'Called about the renewal price' } }));
    await succeeds(result);

    expect(requests[0]).toMatchObject({ method: 'PATCH', body: { description: 'Called about the renewal price' } });
    expect(entry(client, 'deals', 3, 7)?.description).toBe('Called about the renewal price');
    expect(entry(client, 'contacts', 5, 7)?.description).toBe('Called about the renewal price');
    expect(entry(client, 'contacts', 5, 8)).toEqual(email);
    expect(say).toHaveBeenCalledWith({ title: 'Activity saved.' });
  });

  it('clears done when the follow-up date is cleared', async () => {
    fakeApi({ 'PATCH /api/activities/8': email });
    const { client, wrapper } = setup();
    client.setQueryData(keys.timeline('contacts', 5), timeline({ ...email, done: true }));
    const { result } = renderHook(() => useEditActivity(), { wrapper });

    act(() => result.current.mutate({ id: 8, body: { follow_up_date: null } }));
    await succeeds(result);

    expect(entry(client, 'contacts', 5, 8)).toMatchObject({ follow_up_date: null, done: false });
  });

  it('puts it back when the save fails (SH6)', async () => {
    fakeApi({ 'PATCH /api/activities/7': reply(404, { detail: 'Activity not found' }) });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useEditActivity(), { wrapper });

    act(() => result.current.mutate({ id: 7, body: { description: 'Called twice' } }));
    await fails(result);

    expect(client.getQueryData(keys.timeline('deals', 3))).toEqual(dealTimeline);
    expect(client.getQueryData(keys.timeline('contacts', 5))).toEqual(contactTimeline);
    expect(sayError).toHaveBeenCalledWith("Couldn't save the activity. It no longer exists.");
  });
});

describe('deleting an activity', () => {
  it('takes it off the timelines and the dashboard at once', async () => {
    const requests = fakeApi({ 'DELETE /api/activities/7': undefined });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useDeleteActivity(), { wrapper });

    act(() => result.current.mutate({ id: 7 }));
    await succeeds(result);

    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual(['DELETE /api/activities/7']);
    expect(ids(entries(client, 'deals', 3))).toEqual([]);
    expect(ids(entries(client, 'contacts', 5))).toEqual([8, 9]);
    expect(ids(shownDashboard(client)?.follow_ups.overdue)).toEqual([]);
    expect(ids(shownDashboard(client)?.follow_ups.upcoming)).toEqual([8]);
    expect(ids(shownDashboard(client)?.recent)).toEqual([8, 9]);
    expect(say).toHaveBeenCalledWith({ title: 'Activity deleted.' });
  });

  it("puts it back when the delete fails, whether or not the dashboard's loaded (SH6)", async () => {
    fakeApi({ 'DELETE /api/activities/7': reply(404, { detail: 'Activity not found' }) });
    const { client, wrapper } = setup();
    client.removeQueries({ queryKey: keys.dashboard });
    const { result } = renderHook(() => useDeleteActivity(), { wrapper });

    act(() => result.current.mutate({ id: 7 }));
    await fails(result);

    expect(client.getQueryData(keys.timeline('contacts', 5))).toEqual(contactTimeline);
    expect(shownDashboard(client)).toBeUndefined();
    expect(sayError).toHaveBeenCalledWith("Couldn't delete the activity. It no longer exists.");
  });
});

describe('ticking a follow-up (AC5)', () => {
  it("marks it done everywhere at once, takes it off the dashboard's follow-ups and offers Undo", async () => {
    const requests = fakeApi({
      'PATCH /api/activities/8': (req: FakeRequest) => ({ ...email, ...(req.body as object) }),
    });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useTickFollowUp(), { wrapper });

    act(() => result.current.mutate({ id: 8, done: true, description: 'Sent the contract' }));
    await succeeds(result);

    expect(requests[0]).toMatchObject({ method: 'PATCH', path: '/api/activities/8', body: { done: true } });
    expect(entry(client, 'contacts', 5, 8)?.done).toBe(true);
    expect(ids(shownDashboard(client)?.follow_ups.upcoming)).toEqual([]);
    expect(ids(shownDashboard(client)?.follow_ups.overdue)).toEqual([7]);
    expect(say).toHaveBeenCalledWith(
      { title: 'Follow-up done.', detail: 'Sent the contract' },
      { undo: expect.any(Function) },
    );
  });

  it('reopens it, without another message, when Undo is pressed', async () => {
    const requests = fakeApi({
      'PATCH /api/activities/8': (req: FakeRequest) => ({ ...email, ...(req.body as object) }),
    });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useTickFollowUp(), { wrapper });
    act(() => result.current.mutate({ id: 8, done: true, description: 'Sent the contract' }));
    await succeeds(result);

    const undo = vi.mocked(say).mock.calls[0][1]?.undo;
    act(() => undo?.());

    await waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[1].body).toEqual({ done: false });
    await waitFor(() => expect(entry(client, 'contacts', 5, 8)?.done).toBe(false));
    await succeeds(result);
    expect(say).toHaveBeenCalledTimes(1);
  });

  it('leaves the dashboard alone and says nothing when a follow-up is reopened', async () => {
    fakeApi({ 'PATCH /api/activities/8': email });
    const { client, wrapper } = setup();
    client.setQueryData(keys.timeline('contacts', 5), timeline({ ...email, done: true }));
    const { result } = renderHook(() => useTickFollowUp(), { wrapper });

    act(() => result.current.mutate({ id: 8, done: false, description: 'Sent the contract' }));
    await succeeds(result);

    expect(entry(client, 'contacts', 5, 8)?.done).toBe(false);
    expect(shownDashboard(client)).toEqual(dashboard);
    expect(say).not.toHaveBeenCalled();
  });

  it('puts it back and names what could not be done when the save fails (SH6)', async () => {
    fakeApi({ 'PATCH /api/activities/8': reply(404, { detail: 'Activity not found' }) });
    const { client, wrapper } = setup();
    client.removeQueries({ queryKey: keys.dashboard });
    const { result } = renderHook(() => useTickFollowUp(), { wrapper });

    act(() => result.current.mutate({ id: 8, done: true, description: 'Sent the contract' }));
    await fails(result);
    expect(client.getQueryData(keys.timeline('contacts', 5))).toEqual(contactTimeline);
    expect(sayError).toHaveBeenLastCalledWith("Couldn't mark the follow-up as done. It no longer exists.");

    act(() => result.current.mutate({ id: 8, done: false, description: 'Sent the contract' }));
    await waitFor(() => expect(sayError).toHaveBeenCalledTimes(2));
    expect(sayError).toHaveBeenLastCalledWith("Couldn't reopen the follow-up. It no longer exists.");
  });
});
