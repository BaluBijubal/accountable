import { renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { fakeApi } from '../test/fakeApi';
import { keys } from './keys';
import { useMe } from './me';
import { makeQueryClient } from './queryClient';

describe('useMe', () => {
  it('asks the backend who is signed in, and keeps it under its own key', async () => {
    const requests = fakeApi({ 'GET /api/me': { name: 'Robin Voss', email: 'robin@example.com' } });
    const client = makeQueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useMe(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual({ name: 'Robin Voss', email: 'robin@example.com' }));
    expect(requests.map((r) => r.path)).toEqual(['/api/me']);
    expect(client.getQueryData(keys.me)).toEqual(result.current.data);
    expect(keys.search('acme')).toEqual(['search', 'acme']);
  });
});
