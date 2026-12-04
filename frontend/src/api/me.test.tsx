import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeApi, reply } from '../test/fakeApi';
import { keys } from './keys';
import { ASK_AGAIN_EVERY, useMe } from './me';
import { makeQueryClient } from './queryClient';

const ROBIN = { name: 'Robin Voss', email: 'robin@example.com' };

function renderMe() {
  const client = makeQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, ...renderHook(() => useMe(), { wrapper }) };
}

afterEach(() => vi.useRealTimers());

describe('useMe', () => {
  it('asks the backend who is signed in, and keeps it under its own key', async () => {
    const requests = fakeApi({ 'GET /api/me': ROBIN });
    const { client, result } = renderMe();
    await waitFor(() => expect(result.current.data).toEqual(ROBIN));
    expect(requests.map((r) => r.path)).toEqual(['/api/me']);
    expect(client.getQueryData(keys.me)).toEqual(result.current.data);
    expect(keys.search('acme')).toEqual(['search', 'acme']);
  });

  it("asks again now and then while the backend can't say, until it can", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let up = false;
    fakeApi({
      'GET /api/me': () =>
        up ? ROBIN : reply(503, { detail: "Accountable can't reach its database. Try again in a minute." }),
    });
    const { result } = renderMe();
    await waitFor(() => expect(result.current.isError).toBe(true));
    up = true;
    await act(() => vi.advanceTimersByTimeAsync(ASK_AGAIN_EVERY));
    await waitFor(() => expect(result.current.data).toEqual(ROBIN));
  });
});
