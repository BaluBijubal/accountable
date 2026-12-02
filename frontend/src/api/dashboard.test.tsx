import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { fakeApi } from '../test/fakeApi';
import { useDashboard } from './dashboard';
import { makeQueryClient } from './queryClient';
import type { Dashboard } from './types';

const won = { count: 2, revenue: 52_000 };
const dashboard: Dashboard = {
  open: { count: 4, value: 120_000, expected: 61_000, by_stage: [] },
  won_this_month: won,
  won_last_month: won,
  won_12_months: won,
  months: [],
  funnel: [],
  follow_ups: { overdue: [], upcoming: [] },
  recent: [],
};

describe('the dashboard', () => {
  it('reads every figure in one request', async () => {
    const requests = fakeApi({ 'GET /api/dashboard': dashboard });
    const client = makeQueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useDashboard(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual(dashboard));
    expect(requests.map((r) => r.path)).toEqual(['/api/dashboard']);
  });
});
