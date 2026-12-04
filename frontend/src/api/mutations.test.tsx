import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider, useQuery, type QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sayError } from '../components/Messages';
import { fakeApi } from '../test/fakeApi';
import { api, ApiError, BackendDownError, SignedOutError, startSignIn } from './client';
import {
  failureMessage,
  patchInPages,
  prependToPages,
  removeFromPages,
  temporaryId,
  useInstantMutation,
  type InstantOptions,
} from './mutations';
import { makeQueryClient } from './queryClient';

vi.mock('../components/Messages', () => ({ say: vi.fn(), sayError: vi.fn() }));

type Row = { id: number; name: string };
type Page = { items: Row[]; total: number };
type Rename = { id: number; name: string };

const FIRST_PAGE = ['deals', 'list', 1];
const SECOND_PAGE = ['deals', 'list', 2];
const DETAIL = ['deals', 'detail', 1];
const PIPELINE = ['pipeline'];

const firstPage: Page = {
  items: [
    { id: 1, name: 'Harbor renewal' },
    { id: 2, name: 'Pier 9 expansion' },
  ],
  total: 3,
};
const secondPage: Page = { items: [{ id: 3, name: 'Dockside pilot' }], total: 3 };

function setup() {
  const client = makeQueryClient();
  client.setQueryData(FIRST_PAGE, firstPage);
  client.setQueryData(SECOND_PAGE, secondPage);
  client.setQueryData(PIPELINE, { columns: [] });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}

/** A server reply the test sends when it's ready. */
function later<T>() {
  let answer!: (value: T) => void;
  let fail!: (error: Error) => void;
  const promise = new Promise<T>((resolve, reject) => {
    answer = resolve;
    fail = reject;
  });
  return { promise, answer, fail };
}

/** Renaming a deal in the table: a change made through the shared pattern. */
function renameOptions(
  server: (vars: Rename) => Promise<unknown>,
  more: Partial<InstantOptions<Rename, unknown>> = {},
): InstantOptions<Rename, unknown> {
  return {
    mutationFn: server,
    touches: [['deals']],
    what: 'save the deal',
    apply: (qc, { id, name }) => patchInPages<Row>(qc, ['deals', 'list'], id, { name }),
    ...more,
  };
}

const isInvalidated = (client: QueryClient, key: unknown[]) => client.getQueryState(key)?.isInvalidated;
const nameOfFirst = (client: QueryClient) => client.getQueryData<Page>(FIRST_PAGE)?.items[0].name;

afterEach(() => vi.clearAllMocks());

describe('a change', () => {
  it('shows on screen at once, before the server replies', async () => {
    const { client, wrapper } = setup();
    const reply = later<unknown>();
    const { result } = renderHook(() => useInstantMutation(renameOptions(() => reply.promise)), { wrapper });

    act(() => result.current.mutate({ id: 1, name: 'Harbor renewal 2027' }));
    await waitFor(() => expect(nameOfFirst(client)).toBe('Harbor renewal 2027'));
    expect(result.current.isPending).toBe(true);
    expect(client.getQueryData(SECOND_PAGE)).toBe(secondPage);

    reply.answer({});
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(nameOfFirst(client)).toBe('Harbor renewal 2027');
  });

  it('goes back as it was and says what went wrong when the save fails (SH6)', async () => {
    const { client, wrapper } = setup();
    const server = vi.fn().mockRejectedValue(new ApiError(422, 'Enter a name', { name: 'Enter a name' }));
    const { result } = renderHook(() => useInstantMutation(renameOptions(server)), { wrapper });

    act(() => result.current.mutate({ id: 1, name: '' }));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(client.getQueryData(FIRST_PAGE)).toEqual(firstPage);
    expect(sayError).toHaveBeenCalledWith("Couldn't save the deal. Enter a name");
    expect(server).toHaveBeenCalledTimes(1);
  });

  it('names what failed from the change itself', async () => {
    const { wrapper } = setup();
    const server = vi.fn().mockRejectedValue(new ApiError(404, 'Deal not found'));
    const what = ({ name }: Rename) => `rename the deal to ${name}`;
    const { result } = renderHook(() => useInstantMutation(renameOptions(server, { what })), { wrapper });

    act(() => result.current.mutate({ id: 1, name: 'Harbor' }));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(sayError).toHaveBeenCalledWith("Couldn't rename the deal to Harbor. It no longer exists.");
  });

  it('leaves the message to the full-page notice when the backend has stopped', async () => {
    const { client, wrapper } = setup();
    const server = vi.fn().mockRejectedValue(new BackendDownError());
    const { result } = renderHook(() => useInstantMutation(renameOptions(server)), { wrapper });

    act(() => result.current.mutate({ id: 2, name: 'Pier 10' }));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(client.getQueryData(FIRST_PAGE)).toEqual(firstPage);
    expect(sayError).not.toHaveBeenCalled();
  });

  it('goes back as it was and leaves the message to the sign-in screen when the session has ended (SI5)', async () => {
    const { client, wrapper } = setup();
    const server = vi.fn().mockRejectedValue(new SignedOutError());
    const { result } = renderHook(() => useInstantMutation(renameOptions(server)), { wrapper });

    act(() => result.current.mutate({ id: 1, name: 'Harbor renewal 2027' }));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(client.getQueryData(FIRST_PAGE)).toEqual(firstPage);
    expect(sayError).not.toHaveBeenCalled();
  });

  it('lets a change handle an error itself, and still puts the data back', async () => {
    const { client, wrapper } = setup();
    const handled = vi.fn().mockReturnValueOnce(true).mockReturnValueOnce(false);
    const server = vi.fn().mockRejectedValue(new ApiError(422, 'Enter a name'));
    const { result } = renderHook(() => useInstantMutation(renameOptions(server, { onError: handled })), { wrapper });

    act(() => result.current.mutate({ id: 1, name: '' }));
    await waitFor(() => expect(handled).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(client.getQueryData(FIRST_PAGE)).toEqual(firstPage));
    expect(sayError).not.toHaveBeenCalled();

    // A handler that declines leaves the usual message.
    act(() => result.current.mutate({ id: 1, name: '' }));
    await waitFor(() => expect(sayError).toHaveBeenCalledWith("Couldn't save the deal. Enter a name"));
  });

  it('passes the result to the change once the server agrees', async () => {
    const { wrapper } = setup();
    const onSuccess = vi.fn();
    const server = async ({ id, name }: Rename) => ({ id, name, updated: true });
    const { result } = renderHook(() => useInstantMutation(renameOptions(server, { onSuccess })), { wrapper });

    act(() => result.current.mutate({ id: 1, name: 'Harbor' }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(onSuccess).toHaveBeenCalledWith({ id: 1, name: 'Harbor', updated: true }, { id: 1, name: 'Harbor' });
  });
});

describe('a change that answers after the next person has signed in (SI4)', () => {
  /** Robin renames a deal and signs out before the server answers. Tess signs in and sees her own copy. */
  async function renameThenSwitch(more: Partial<InstantOptions<Rename, unknown>> = {}) {
    const { client, wrapper } = setup();
    const server = later<unknown>();
    const endRobin = startSignIn({ token: async () => 'robin', onSignedOut: () => {} });
    const { result } = renderHook(() => useInstantMutation(renameOptions(() => server.promise, more)), { wrapper });
    act(() => result.current.mutate({ id: 1, name: "Robin's rename" }));
    await waitFor(() => expect(nameOfFirst(client)).toBe("Robin's rename"));

    endRobin();
    act(() => client.clear());
    const endTess = startSignIn({ token: async () => 'tess', onSignedOut: () => {} });
    act(() => client.setQueryData(FIRST_PAGE, { items: [{ id: 1, name: "Tess's copy" }], total: 1 }));
    return { client, result, server, endTess };
  }

  it("puts nothing of the last person's back, and says nothing, when it fails", async () => {
    const { client, result, server, endTess } = await renameThenSwitch();
    server.fail(new ApiError(422, 'Enter a name', { name: 'Enter a name' }));
    await waitFor(() => expect(result.current.isError).toBe(true));
    endTess();
    expect(nameOfFirst(client)).toBe("Tess's copy");
    expect(sayError).not.toHaveBeenCalled();
    expect(isInvalidated(client, FIRST_PAGE)).toBe(false);
  });

  it('tells nobody when it succeeds', async () => {
    const onSuccess = vi.fn();
    const { result, server, endTess } = await renameThenSwitch({ onSuccess });
    server.answer({});
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    endTess();
    expect(onSuccess).not.toHaveBeenCalled();
  });
});

describe('fetching again after a change', () => {
  it('marks every query stale and fetches the ones on screen again', async () => {
    const { client, wrapper } = setup();
    const requests = fakeApi({ 'GET /api/deals/1': { id: 1, name: 'Harbor renewal' } });
    const touches = vi.fn((vars: Rename) => [['deals', 'detail', vars.id]]);
    const { result } = renderHook(
      () => ({
        detail: useQuery({ queryKey: DETAIL, queryFn: () => api.get('/deals/1') }),
        rename: useInstantMutation(renameOptions(async () => ({}), { touches, apply: undefined })),
      }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.detail.isSuccess).toBe(true));

    act(() => result.current.rename.mutate({ id: 1, name: 'Harbor' }));
    await waitFor(() => expect(requests).toHaveLength(2));
    expect(touches).toHaveBeenCalledWith({ id: 1, name: 'Harbor' });
    expect(isInvalidated(client, FIRST_PAGE)).toBe(true);
    expect(isInvalidated(client, PIPELINE)).toBe(true);
  });

  it('waits until the last waiting change has settled, so an old fetch never lands after a new change', async () => {
    const { client, wrapper } = setup();
    const first = later<unknown>();
    const second = later<unknown>();
    const { result } = renderHook(
      () => ({
        first: useInstantMutation(renameOptions(() => first.promise)),
        second: useInstantMutation(renameOptions(() => second.promise)),
      }),
      { wrapper },
    );

    act(() => result.current.first.mutate({ id: 1, name: 'Harbor' }));
    act(() => result.current.second.mutate({ id: 2, name: 'Pier 10' }));
    await waitFor(() => expect(client.isMutating()).toBe(2));

    first.answer({});
    await waitFor(() => expect(result.current.first.isSuccess).toBe(true));
    expect(isInvalidated(client, FIRST_PAGE)).toBe(false);

    second.fail(new ApiError(422, 'Enter a name'));
    await waitFor(() => expect(result.current.second.isError).toBe(true));
    expect(isInvalidated(client, FIRST_PAGE)).toBe(true);
  });

  it("forgets a deleted record's queries instead of fetching them again", async () => {
    const { client, wrapper } = setup();
    const TIMELINE = ['timeline', 'deals', 1];
    client.setQueryData(TIMELINE, { pages: [], pageParams: [] });
    const requests = fakeApi({ 'GET /api/deals/1': { id: 1, name: 'Harbor renewal' } });
    const forget = (vars: Rename) => [
      ['deals', 'detail', vars.id],
      ['timeline', 'deals', vars.id],
    ];
    // The record's page stops asking for it as it's left, as the record pages do.
    const { result, rerender } = renderHook(
      ({ leaving }) => ({
        detail: useQuery({ queryKey: DETAIL, queryFn: () => api.get('/deals/1'), enabled: !leaving }),
        remove: useInstantMutation(renameOptions(async () => undefined, { forget })),
      }),
      { wrapper, initialProps: { leaving: false } },
    );
    await waitFor(() => expect(result.current.detail.isSuccess).toBe(true));

    rerender({ leaving: true });
    act(() => result.current.remove.mutate({ id: 1, name: 'Harbor renewal' }));
    await waitFor(() => expect(result.current.remove.isSuccess).toBe(true));
    expect(client.getQueryData(DETAIL)).toBeUndefined();
    expect(client.getQueryData(TIMELINE)).toBeUndefined();
    expect(isInvalidated(client, FIRST_PAGE)).toBe(true);
    expect(requests).toHaveLength(1);
  });

  it('keeps the record when its delete fails', async () => {
    const { client, wrapper } = setup();
    client.setQueryData(DETAIL, { id: 1, name: 'Harbor renewal' });
    const forget = (vars: Rename) => [['deals', 'detail', vars.id]];
    const server = vi.fn().mockRejectedValue(new ApiError(409, 'Busy'));
    const { result } = renderHook(() => useInstantMutation(renameOptions(server, { forget })), { wrapper });

    act(() => result.current.mutate({ id: 1, name: 'Harbor renewal' }));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(client.getQueryData(DETAIL)).toEqual({ id: 1, name: 'Harbor renewal' });
    expect(isInvalidated(client, DETAIL)).toBe(true);
  });
});

describe('failure messages', () => {
  it('says a missing record no longer exists', () => {
    expect(failureMessage(new ApiError(404, 'Deal not found'), 'save the deal')).toBe(
      "Couldn't save the deal. It no longer exists.",
    );
  });

  it("gives the server's reason for a rejected form", () => {
    expect(failureMessage(new ApiError(422, 'Enter a value'), 'add the deal')).toBe(
      "Couldn't add the deal. Enter a value",
    );
  });

  it('asks to check that Accountable is running for anything else', () => {
    const advice = "Couldn't move the deal. Check that Accountable is still running, then try again.";
    expect(failureMessage(new ApiError(500, 'Something went wrong in Accountable.'), 'move the deal')).toBe(advice);
    expect(failureMessage(new TypeError('Failed to fetch'), 'move the deal')).toBe(advice);
  });
});

describe('table pages in the cache', () => {
  function cached() {
    const client = makeQueryClient();
    client.setQueryData(FIRST_PAGE, firstPage);
    client.setQueryData(SECOND_PAGE, secondPage);
    client.setQueryData(['contacts', 'list', 1], { items: [{ id: 1, name: 'Maya Chen' }], total: 1 });
    return client;
  }

  it('puts a new row at the top of every page of one table and counts it', () => {
    const client = cached();
    prependToPages<Row>(client, ['deals', 'list'], { id: -1, name: 'New deal' });
    expect(client.getQueryData(FIRST_PAGE)).toEqual({
      items: [{ id: -1, name: 'New deal' }, ...firstPage.items],
      total: 4,
    });
    expect(client.getQueryData<Page>(SECOND_PAGE)?.items.map((r) => r.id)).toEqual([-1, 3]);
    expect(client.getQueryData<Page>(['contacts', 'list', 1])?.total).toBe(1);
  });

  it('changes a row only on the page that holds it', () => {
    const client = cached();
    patchInPages<Row>(client, ['deals', 'list'], 3, { name: 'Dockside rollout' });
    expect(client.getQueryData(SECOND_PAGE)).toEqual({ items: [{ id: 3, name: 'Dockside rollout' }], total: 3 });
    expect(client.getQueryData(FIRST_PAGE)).toBe(firstPage);
  });

  it('takes a row off the page that holds it and counts one fewer', () => {
    const client = cached();
    removeFromPages<Row>(client, ['deals', 'list'], 2);
    expect(client.getQueryData(FIRST_PAGE)).toEqual({ items: [{ id: 1, name: 'Harbor renewal' }], total: 2 });
    expect(client.getQueryData(SECOND_PAGE)).toBe(secondPage);
  });

  it('leaves a table that has no data yet alone', async () => {
    const client = makeQueryClient();
    await client.prefetchQuery({ queryKey: FIRST_PAGE, queryFn: () => Promise.reject(new ApiError(404, 'Gone')) });
    prependToPages<Row>(client, ['deals', 'list'], { id: -1, name: 'New deal' });
    expect(client.getQueryData(FIRST_PAGE)).toBeUndefined();
  });
});

describe('temporary ids', () => {
  it('are negative and never repeat, so they never clash with a saved record', () => {
    const ids = [temporaryId(), temporaryId(), temporaryId()];
    expect(ids.every((id) => id < 0)).toBe(true);
    expect(new Set(ids).size).toBe(3);
  });
});
