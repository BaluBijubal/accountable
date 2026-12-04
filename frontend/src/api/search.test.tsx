import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { fakeApi, type FakeRequest } from '../test/fakeApi';
import { makeQueryClient } from './queryClient';
import { useSearch } from './search';
import type { SearchResults } from './types';

const NOTHING: SearchResults = { organizations: [], contacts: [], deals: [] };
const found = (name: string): SearchResults => ({ ...NOTHING, organizations: [{ id: 1, name, industry: null }] });

const searches = (requests: FakeRequest[]) => requests.map((r) => r.path);

/** The hook as the top bar holds it: the box starts empty. */
function renderSearch() {
  const client = makeQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(({ text }) => useSearch(text), { wrapper, initialProps: { text: '' } });
}

describe('useSearch (SH9)', () => {
  it('asks once the typing stops, for the trimmed text, and gives the answer with its text', async () => {
    const requests = fakeApi({ 'GET /api/search': found('Acme Logistics') });
    const { result, rerender } = renderSearch();
    rerender({ text: 'a' });
    rerender({ text: 'ac' });
    rerender({ text: ' acme ' });
    expect(result.current).toBeUndefined();
    await waitFor(() => expect(result.current?.q).toBe('acme'));
    expect(result.current?.organizations[0].name).toBe('Acme Logistics');
    expect(searches(requests)).toEqual(['/api/search?q=acme']);
  });

  it('asks nothing for blank text, and gives nothing at once when the box is emptied', async () => {
    const requests = fakeApi({ 'GET /api/search': found('Acme Logistics') });
    const { result, rerender } = renderSearch();
    rerender({ text: 'acme' });
    await waitFor(() => expect(result.current?.q).toBe('acme'));
    rerender({ text: '   ' });
    expect(result.current).toBeUndefined();
    await act(() => new Promise((resolve) => setTimeout(resolve, 250)));
    expect(result.current).toBeUndefined();
    expect(searches(requests)).toEqual(['/api/search?q=acme']);
  });

  it('keeps the last answer while the next is on its way', async () => {
    let answer!: () => void;
    const held = new Promise<void>((resolve) => (answer = resolve));
    fakeApi({
      'GET /api/search?q=acme': found('Acme Logistics'),
      'GET /api/search?q=acme+l': async () => {
        await held;
        return found('Acme Logistics');
      },
    });
    const { result, rerender } = renderSearch();
    rerender({ text: 'acme' });
    await waitFor(() => expect(result.current?.q).toBe('acme'));
    rerender({ text: 'acme l' });
    await act(() => new Promise((resolve) => setTimeout(resolve, 250)));
    expect(result.current?.q).toBe('acme');
    answer();
    await waitFor(() => expect(result.current?.q).toBe('acme l'));
  });
});
