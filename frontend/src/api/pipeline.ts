import { useQuery } from '@tanstack/react-query';
import { api } from './client';
import { keys } from './keys';
import type { Pipeline } from './types';

export function usePipeline() {
  return useQuery({ queryKey: keys.pipeline, queryFn: () => api.get<Pipeline>('/pipeline') });
}
