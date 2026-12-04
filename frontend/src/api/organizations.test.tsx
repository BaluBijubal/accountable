import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { say, sayError } from '../components/Messages';
import { fakeApi, reply } from '../test/fakeApi';
import { keys, type TableParams } from './keys';
import {
  organizationImpact,
  useAddOrganization,
  useDeleteOrganization,
  useEditOrganization,
  useIndustries,
  useOrganization,
  useOrganizationList,
  useOrganizationOptions,
} from './organizations';
import { makeQueryClient } from './queryClient';
import type { Organization, OrganizationDetail, OrganizationPage, OrganizationRow } from './types';

vi.mock('../components/Messages', () => ({ say: vi.fn(), sayError: vi.fn() }));

const harborFoods: OrganizationRow = {
  id: 1,
  name: 'Harbor Foods',
  industry: 'Food',
  website: 'harborfoods.com',
  contact_count: 2,
  open_count: 2,
  open_value: 50_000,
};
const pierHoldings: OrganizationRow = {
  id: 2,
  name: 'Pier Holdings',
  industry: null,
  website: null,
  contact_count: 0,
  open_count: 0,
  open_value: 0,
};
const harborDetail: OrganizationDetail = {
  id: 1,
  name: 'Harbor Foods',
  industry: 'Food',
  website: 'harborfoods.com',
  notes: null,
  created_at: '2026-11-01T17:00:00Z',
  updated_at: '2026-11-01T17:00:00Z',
  added_by: 'Robin Voss',
  changed_by: 'Robin Voss',
  open_count: 2,
  open_value: 50_000,
  won_value: 18_500,
  contacts: [],
  deals: [],
};

function saved(id: number, name: string): Organization {
  return {
    id,
    name,
    industry: null,
    website: null,
    notes: null,
    created_at: '2026-12-01T17:00:00Z',
    updated_at: '2026-12-01T17:00:00Z',
  };
}

const PARAMS: TableParams = { q: '', sort: 'name', dir: 'asc', page: 1, status: '' };
const firstPage: OrganizationPage = { items: [harborFoods, pierHoldings], total: 2, page: 1, page_size: 50 };

/** The table's first page and Harbor Foods' page, both loaded. */
function setup() {
  const client = makeQueryClient();
  client.setQueryData(keys.organizationList(PARAMS), firstPage);
  client.setQueryData(keys.organization(1), harborDetail);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}

const listed = (client: QueryClient) => client.getQueryData<OrganizationPage>(keys.organizationList(PARAMS));
const row = (client: QueryClient, id: number) => listed(client)?.items.find((o) => o.id === id);
const detail = (client: QueryClient) => client.getQueryData<OrganizationDetail>(keys.organization(1));

async function succeeds(result: { current: { isSuccess: boolean } }) {
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
}

async function fails(result: { current: { isError: boolean } }) {
  await waitFor(() => expect(result.current.isError).toBe(true));
}

afterEach(() => vi.clearAllMocks());

describe('reading organizations', () => {
  it('reads a page of the table with its search', async () => {
    const requests = fakeApi({ 'GET /api/organizations': firstPage });
    const { wrapper } = setup();
    const { result } = renderHook(() => useOrganizationList({ ...PARAMS, q: 'harbor' }), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual(firstPage));
    expect(requests.map((r) => r.path)).toEqual(['/api/organizations?q=harbor&sort=name&dir=asc&page=1']);
  });

  it('reads one organization, but only once it is enabled', async () => {
    const pierDetail: OrganizationDetail = { ...harborDetail, id: 2, name: 'Pier Holdings', won_value: 0 };
    const requests = fakeApi({ 'GET /api/organizations/2': pierDetail });
    const { wrapper } = setup();
    const { result, rerender } = renderHook(({ enabled }) => useOrganization(2, enabled), {
      wrapper,
      initialProps: { enabled: false },
    });
    expect(requests).toHaveLength(0);
    rerender({ enabled: true });
    await waitFor(() => expect(result.current.data).toEqual(pierDetail));
    expect(requests.map((r) => r.path)).toEqual(['/api/organizations/2']);
  });

  it("offers organizations to choose from, once they're asked for", async () => {
    const options = [{ id: 1, name: 'Harbor Foods' }];
    const requests = fakeApi({ 'GET /api/organizations/options': options });
    const { wrapper } = setup();
    const { result, rerender } = renderHook(({ q, enabled }) => useOrganizationOptions(q, enabled), {
      wrapper,
      initialProps: { q: 'har', enabled: false },
    });
    expect(requests).toHaveLength(0);

    rerender({ q: 'har', enabled: true });
    await waitFor(() => expect(result.current.data).toEqual(options));
    rerender({ q: '', enabled: true });
    await waitFor(() => expect(requests).toHaveLength(2));
    expect(requests.map((r) => r.path)).toEqual(['/api/organizations/options?q=har', '/api/organizations/options']);
  });

  it('reads the industries already in use', async () => {
    fakeApi({ 'GET /api/organizations/industries': ['Food', 'Logistics'] });
    const { wrapper } = setup();
    const { result } = renderHook(() => useIndustries(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual(['Food', 'Logistics']));
  });

  it('reads what deleting an organization would affect', async () => {
    fakeApi({ 'GET /api/organizations/1/delete-impact': { contacts: 2, deals: 3 } });
    await expect(organizationImpact(1)).resolves.toEqual({ contacts: 2, deals: 3 });
  });
});

describe('adding an organization', () => {
  it('shows the new organization at the top of the table at once, with a link to open it (FM8)', async () => {
    const requests = fakeApi({ 'POST /api/organizations': saved(9, 'Dockside Co') });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useAddOrganization(), { wrapper });
    const body = { name: 'Dockside Co', industry: 'Logistics', website: 'dockside.co' };

    act(() => result.current.mutate(body));
    await succeeds(result);

    expect(requests[0]).toMatchObject({ method: 'POST', path: '/api/organizations', body });
    const added = listed(client)!.items[0];
    expect(added.id).toBeLessThan(0);
    expect(added).toMatchObject({ ...body, contact_count: 0, open_count: 0, open_value: 0 });
    expect(listed(client)?.total).toBe(3);
    expect(say).toHaveBeenCalledWith(
      { title: 'Organization added.', detail: 'Dockside Co' },
      { link: { to: '/organizations/9', label: 'Open' } },
    );
    expect(client.getQueryState(keys.organizationList(PARAMS))?.isInvalidated).toBe(true);
  });

  it('leaves out what the form left empty, and adds quietly from another form', async () => {
    fakeApi({ 'POST /api/organizations': saved(9, 'Dockside Co') });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useAddOrganization({ quiet: true }), { wrapper });

    act(() => result.current.mutate({ name: 'Dockside Co' }));
    await succeeds(result);

    expect(listed(client)?.items[0]).toMatchObject({ name: 'Dockside Co', industry: null, website: null });
    expect(say).not.toHaveBeenCalled();
  });

  it('puts the table back when the save fails (SH6)', async () => {
    fakeApi({ 'POST /api/organizations': reply(422, { detail: [{ field: 'name', message: 'Enter a name' }] }) });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useAddOrganization(), { wrapper });

    act(() => result.current.mutate({ name: '' }));
    await fails(result);

    expect(listed(client)).toEqual(firstPage);
    expect(sayError).toHaveBeenCalledWith("Couldn't add the organization. Enter a name");
  });
});

describe('editing an organization', () => {
  it('changes the organization in the table and on its page at once', async () => {
    const requests = fakeApi({ 'PATCH /api/organizations/1': saved(1, 'Harbor Foods') });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useEditOrganization(), { wrapper });

    act(() => result.current.mutate({ id: 1, body: { industry: 'Hospitality' } }));
    await succeeds(result);

    expect(requests[0]).toMatchObject({ method: 'PATCH', body: { industry: 'Hospitality' } });
    expect(row(client, 1)).toMatchObject({ industry: 'Hospitality', open_value: 50_000 });
    expect(detail(client)).toMatchObject({ industry: 'Hospitality', won_value: 18_500 });
    expect(row(client, 2)).toEqual(pierHoldings);
    expect(say).toHaveBeenCalledWith({ title: 'Organization saved.' });
  });

  it("changes the table's row when the organization's page isn't loaded", async () => {
    fakeApi({ 'PATCH /api/organizations/2': saved(2, 'Pier Holdings Ltd') });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useEditOrganization(), { wrapper });

    act(() => result.current.mutate({ id: 2, body: { name: 'Pier Holdings Ltd' } }));
    await succeeds(result);

    expect(row(client, 2)).toMatchObject({ name: 'Pier Holdings Ltd' });
    expect(client.getQueryData(keys.organization(2))).toBeUndefined();
  });

  it('puts the organization back when the save fails (SH6)', async () => {
    fakeApi({ 'PATCH /api/organizations/1': reply(404, { detail: 'Organization not found' }) });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useEditOrganization(), { wrapper });

    act(() => result.current.mutate({ id: 1, body: { name: 'Harbour Foods' } }));
    await fails(result);

    expect(listed(client)).toEqual(firstPage);
    expect(detail(client)).toEqual(harborDetail);
    expect(sayError).toHaveBeenCalledWith("Couldn't save the organization. It no longer exists.");
  });
});

describe('deleting an organization', () => {
  it('takes it off the table at once, and forgets its page and timeline', async () => {
    const requests = fakeApi({ 'DELETE /api/organizations/1': undefined });
    const { client, wrapper } = setup();
    client.setQueryData(keys.timeline('organizations', 1), { pages: [], pageParams: [] });
    const { result } = renderHook(() => useDeleteOrganization(), { wrapper });

    act(() => result.current.mutate({ id: 1, name: 'Harbor Foods' }));
    await succeeds(result);

    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual(['DELETE /api/organizations/1']);
    expect(listed(client)).toMatchObject({ items: [pierHoldings], total: 1 });
    expect(detail(client)).toBeUndefined();
    expect(client.getQueryData(keys.timeline('organizations', 1))).toBeUndefined();
    expect(say).toHaveBeenCalledWith({ title: 'Organization deleted.', detail: 'Harbor Foods' });
  });

  it('puts it back when the delete fails (SH6)', async () => {
    fakeApi({ 'DELETE /api/organizations/1': reply(404, { detail: 'Organization not found' }) });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useDeleteOrganization(), { wrapper });

    act(() => result.current.mutate({ id: 1, name: 'Harbor Foods' }));
    await fails(result);

    expect(listed(client)).toEqual(firstPage);
    expect(detail(client)).toEqual(harborDetail);
    expect(sayError).toHaveBeenCalledWith("Couldn't delete the organization. It no longer exists.");
  });
});
