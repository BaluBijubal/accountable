import { QueryClient } from '@tanstack/react-query';
import { ApiError, BackendDownError } from './client';

/** Retries once for a passing problem, never for a stopped backend or a missing record. Changes are never retried. */
export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failures, error) =>
          !(error instanceof BackendDownError) && !(error instanceof ApiError) && failures < 1,
        staleTime: 5_000,
      },
      mutations: { retry: false },
    },
  });
}
