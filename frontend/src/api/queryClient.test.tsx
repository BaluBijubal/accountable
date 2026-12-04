import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider, useMutation } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { reportBackendUp } from '../lib/useBackendStatus';
import { fakeApi, reply } from '../test/fakeApi';
import { api, ApiError, BackendDownError, SignedOutError } from './client';
import { makeQueryClient } from './queryClient';

/** A reply that can't be read: neither an error from the server nor a stopped backend. */
function garbledReplies() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('<html>', { status: 200 })),
  );
}

// No pause between tries, so the test doesn't wait a second for the retry.
const fetchDeals = (client: ReturnType<typeof makeQueryClient>) =>
  client.fetchQuery({ queryKey: ['deals'], queryFn: () => api.get('/deals'), retryDelay: 0 });

afterEach(() => {
  vi.useRealTimers();
  act(() => reportBackendUp());
});

describe('the query client', () => {
  it('tries once more after a passing problem', async () => {
    garbledReplies();
    await expect(fetchDeals(makeQueryClient())).rejects.toThrow(SyntaxError);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('never tries again for a missing record', async () => {
    const requests = fakeApi({ 'GET /api/deals': reply(404, { detail: 'Not found' }) });
    await expect(fetchDeals(makeQueryClient())).rejects.toBeInstanceOf(ApiError);
    expect(requests).toHaveLength(1);
  });

  it('never tries again when the backend has stopped', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(fetchDeals(makeQueryClient())).rejects.toBeInstanceOf(BackendDownError);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('never tries again when the session has ended', async () => {
    const requests = fakeApi({ 'GET /api/deals': reply(401, { detail: 'Sign in to continue' }) });
    await expect(fetchDeals(makeQueryClient())).rejects.toBeInstanceOf(SignedOutError);
    expect(requests).toHaveLength(1);
  });

  it('never tries a change again', async () => {
    garbledReplies();
    const client = makeQueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useMutation({ mutationFn: () => api.post('/deals', {}) }), { wrapper });
    act(() => result.current.mutate());
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('keeps data fresh for five seconds', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 1, 9, 0, 0));
    const requests = fakeApi({ 'GET /api/deals': { items: [] } });
    const client = makeQueryClient();
    await fetchDeals(client);
    vi.setSystemTime(new Date(2026, 11, 1, 9, 0, 4));
    await fetchDeals(client);
    expect(requests).toHaveLength(1);
    vi.setSystemTime(new Date(2026, 11, 1, 9, 0, 6));
    await fetchDeals(client);
    expect(requests).toHaveLength(2);
  });
});
