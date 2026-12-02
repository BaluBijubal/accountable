import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { fakeApi } from '../test/fakeApi';
import { usePipeline } from './pipeline';
import { makeQueryClient } from './queryClient';
import type { Pipeline } from './types';

const pipeline: Pipeline = {
  board: { count: 1, value: 40_000, expected: 20_000 },
  columns: [
    {
      stage: 'proposal',
      count: 1,
      value: 40_000,
      expected: 20_000,
      cards: [
        {
          id: 3,
          name: 'Harbor renewal',
          organization: { id: 1, name: 'Harbor Foods' },
          value: 40_000,
          probability: 50,
          close_date: '2026-12-20',
          is_late: false,
        },
      ],
    },
  ],
};

describe('the pipeline', () => {
  it('reads the board in one request', async () => {
    const requests = fakeApi({ 'GET /api/pipeline': pipeline });
    const client = makeQueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => usePipeline(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual(pipeline));
    expect(requests.map((r) => r.path)).toEqual(['/api/pipeline']);
  });
});
