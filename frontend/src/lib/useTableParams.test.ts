import { act, renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';
import { useTableParams, type TableDefaults } from './useTableParams';

const DEFAULTS: TableDefaults = { sort: 'name', dir: 'asc' };

function setup(path: string) {
  let location = '';
  let api: ReturnType<typeof useTableParams> | undefined;
  function Probe() {
    api = useTableParams(DEFAULTS);
    const here = useLocation();
    location = here.pathname + here.search;
    return null;
  }
  const router = createMemoryRouter([{ path: '*', element: createElement(Probe) }], { initialEntries: [path] });
  renderHook(() => null, {
    wrapper: ({ children }: { children: ReactNode }) =>
      createElement('div', null, createElement(RouterProvider, { router }), children),
  });
  return { get: () => api!, where: () => location, router };
}

describe('useTableParams', () => {
  it('reads search, sort, direction, page and status from the address', () => {
    const t = setup('/contacts?q=chen&sort=status&dir=desc&page=3&status=lead');
    expect(t.get().params).toEqual({ q: 'chen', sort: 'status', dir: 'desc', page: 3, status: 'lead' });
  });

  it('falls back to the defaults', () => {
    const t = setup('/contacts?page=abc&dir=sideways');
    expect(t.get().params).toEqual({ q: '', sort: 'name', dir: 'asc', page: 1, status: '' });
  });

  it('writes changes to the address and leaves defaults out', () => {
    const t = setup('/deals');
    act(() => t.get().sortBy('value'));
    expect(t.where()).toBe('/deals?sort=value');
    act(() => t.get().sortBy('value'));
    expect(t.where()).toBe('/deals?sort=value&dir=desc');
    act(() => t.get().setPage(4));
    expect(t.where()).toBe('/deals?sort=value&dir=desc&page=4');
    act(() => t.get().sortBy('name'));
    expect(t.where()).toBe('/deals');
  });

  it('goes back to page 1 for a new search or status', () => {
    const t = setup('/contacts?page=5');
    act(() => t.get().setQuery('maya'));
    expect(t.where()).toBe('/contacts?q=maya');
    act(() => t.get().setPage(2));
    act(() => t.get().setStatus('customer'));
    expect(t.where()).toBe('/contacts?q=maya&status=customer');
    act(() => t.get().setQuery(''));
    expect(t.where()).toBe('/contacts?status=customer');
  });

  it('keeps them through Back', () => {
    const t = setup('/deals');
    act(() => t.get().sortBy('value'));
    act(() => {
      void t.router.navigate('/deals/7');
    });
    act(() => {
      void t.router.navigate(-1);
    });
    expect(t.where()).toBe('/deals?sort=value');
    expect(t.get().params.sort).toBe('value');
  });
});
