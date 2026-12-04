import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { say, sayError } from '../components/Messages';
import { fakeApi, reply } from '../test/fakeApi';
import {
  contactImpact,
  useAddContact,
  useContact,
  useContactList,
  useContactOptions,
  useDeleteContact,
  useEditContact,
} from './contacts';
import { keys, type TableParams } from './keys';
import { makeQueryClient } from './queryClient';
import type { Contact, ContactDetail, ContactPage, Ref } from './types';

vi.mock('../components/Messages', () => ({ say: vi.fn(), sayError: vi.fn() }));

const harborFoods: Ref = { id: 1, name: 'Harbor Foods' };
const pierHoldings: Ref = { id: 2, name: 'Pier Holdings' };

function contact(id: number, changes: Partial<Contact> = {}): Contact {
  return {
    id,
    name: `Contact ${id}`,
    email: null,
    phone: null,
    job_title: null,
    organization_id: 1,
    organization: harborFoods,
    status: 'lead',
    created_at: '2026-11-01T17:00:00Z',
    updated_at: '2026-11-01T17:00:00Z',
    ...changes,
  };
}

const maya = contact(5, { name: 'Maya Chen', email: 'maya@harborfoods.com', status: 'customer' });
const omar = contact(6, { name: 'Omar Haddad' });
const mayaDetail: ContactDetail = { ...maya, added_by: 'Robin Voss', changed_by: 'Robin Voss', deals: [] };

const PARAMS: TableParams = { q: '', sort: 'name', dir: 'asc', page: 1, status: '' };
const firstPage: ContactPage = {
  items: [maya, omar],
  total: 2,
  page: 1,
  page_size: 50,
  status_counts: { all: 2, lead: 1, qualified: 0, customer: 1 },
};

/** The table's first page and Maya's page, both loaded. */
function setup() {
  const client = makeQueryClient();
  client.setQueryData(keys.contactList(PARAMS), firstPage);
  client.setQueryData(keys.contact(5), mayaDetail);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}

const listed = (client: QueryClient) => client.getQueryData<ContactPage>(keys.contactList(PARAMS));
const row = (client: QueryClient, id: number) => listed(client)?.items.find((c) => c.id === id);
const detail = (client: QueryClient) => client.getQueryData<ContactDetail>(keys.contact(5));

async function succeeds(result: { current: { isSuccess: boolean } }) {
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
}

async function fails(result: { current: { isError: boolean } }) {
  await waitFor(() => expect(result.current.isError).toBe(true));
}

afterEach(() => vi.clearAllMocks());

describe('reading contacts', () => {
  it('reads a page of the table, filtered by status', async () => {
    const requests = fakeApi({ 'GET /api/contacts': firstPage });
    const { wrapper } = setup();
    const { result } = renderHook(() => useContactList({ ...PARAMS, status: 'customer' }), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual(firstPage));
    expect(requests.map((r) => r.path)).toEqual(['/api/contacts?sort=name&dir=asc&page=1&status=customer']);
  });

  it('reads one contact, but only once it is enabled', async () => {
    const omarDetail: ContactDetail = { ...omar, added_by: null, changed_by: null, deals: [] };
    const requests = fakeApi({ 'GET /api/contacts/6': omarDetail });
    const { wrapper } = setup();
    const { result, rerender } = renderHook(({ enabled }) => useContact(6, enabled), {
      wrapper,
      initialProps: { enabled: false },
    });
    expect(requests).toHaveLength(0);
    rerender({ enabled: true });
    await waitFor(() => expect(result.current.data).toEqual(omarDetail));
    expect(requests.map((r) => r.path)).toEqual(['/api/contacts/6']);
  });

  it("offers contacts to choose from, by name or by organization, once they're asked for", async () => {
    const requests = fakeApi({ 'GET /api/contacts/options': [{ id: 5, name: 'Maya Chen' }] });
    const { wrapper } = setup();
    const { result, rerender } = renderHook(
      ({ q, organizationId, enabled }) => useContactOptions(q, organizationId, enabled),
      { wrapper, initialProps: { q: 'ma', organizationId: null as number | null, enabled: false } },
    );
    expect(requests).toHaveLength(0);

    rerender({ q: 'ma', organizationId: null, enabled: true });
    await waitFor(() => expect(result.current.data).toEqual([{ id: 5, name: 'Maya Chen' }]));
    rerender({ q: '', organizationId: 1, enabled: true });
    await waitFor(() => expect(requests).toHaveLength(2));
    expect(requests.map((r) => r.path)).toEqual([
      '/api/contacts/options?q=ma',
      '/api/contacts/options?organization_id=1',
    ]);
  });

  it('reads what deleting a contact would affect', async () => {
    fakeApi({ 'GET /api/contacts/5/delete-impact': { deals: 1, activities: 4 } });
    await expect(contactImpact(5)).resolves.toEqual({ deals: 1, activities: 4 });
  });
});

describe('adding a contact', () => {
  it('shows the new contact at the top of the table at once, with a link to open it (FM8)', async () => {
    const requests = fakeApi({ 'POST /api/contacts': contact(14, { name: 'Lena Park' }) });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useAddContact(), { wrapper });
    const body = {
      name: 'Lena Park',
      email: 'lena@pier.com',
      phone: '555-0100',
      job_title: 'Buyer',
      organization_id: 2,
      status: 'qualified',
    } as const;

    act(() => result.current.mutate({ body, organization: pierHoldings }));
    await succeeds(result);

    expect(requests[0]).toMatchObject({ method: 'POST', path: '/api/contacts', body });
    const added = listed(client)!.items[0];
    expect(added.id).toBeLessThan(0);
    expect(added).toMatchObject({ ...body, organization: pierHoldings });
    expect(listed(client)?.total).toBe(3);
    expect(say).toHaveBeenCalledWith(
      { title: 'Contact added.', detail: 'Lena Park' },
      { link: { to: '/contacts/14', label: 'Open' } },
    );
    expect(client.getQueryState(keys.contactList(PARAMS))?.isInvalidated).toBe(true);
  });

  it('leaves out what the form left empty, and adds quietly from another form', async () => {
    fakeApi({ 'POST /api/contacts': contact(14, { name: 'Lena Park' }) });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useAddContact({ quiet: true }), { wrapper });

    act(() => result.current.mutate({ body: { name: 'Lena Park', status: 'lead' }, organization: null }));
    await succeeds(result);

    expect(listed(client)?.items[0]).toMatchObject({
      name: 'Lena Park',
      email: null,
      phone: null,
      job_title: null,
      organization_id: null,
      organization: null,
      status: 'lead',
    });
    expect(say).not.toHaveBeenCalled();
  });

  it('puts the table back when the save fails (SH6)', async () => {
    fakeApi({ 'POST /api/contacts': reply(422, { detail: [{ field: 'email', message: 'Enter a valid email' }] }) });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useAddContact(), { wrapper });

    act(() =>
      result.current.mutate({ body: { name: 'Lena Park', email: 'lena', status: 'lead' }, organization: null }),
    );
    await fails(result);

    expect(listed(client)).toEqual(firstPage);
    expect(sayError).toHaveBeenCalledWith("Couldn't add the contact. Enter a valid email");
  });
});

describe('editing a contact', () => {
  it('changes the contact in the table and on its page at once', async () => {
    const requests = fakeApi({ 'PATCH /api/contacts/5': maya });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useEditContact(), { wrapper });

    act(() => result.current.mutate({ id: 5, body: { job_title: 'Head of purchasing' } }));
    await succeeds(result);

    expect(requests[0]).toMatchObject({ method: 'PATCH', body: { job_title: 'Head of purchasing' } });
    const changed = { job_title: 'Head of purchasing', organization: harborFoods, name: 'Maya Chen' };
    expect(row(client, 5)).toMatchObject(changed);
    expect(detail(client)).toMatchObject(changed);
    expect(row(client, 6)).toEqual(omar);
    expect(say).toHaveBeenCalledWith({ title: 'Contact saved.' });
  });

  it("changes the contact's organization, whether or not its page is loaded", async () => {
    fakeApi({ 'PATCH /api/contacts/6': omar });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useEditContact(), { wrapper });

    act(() => result.current.mutate({ id: 6, body: { organization_id: 2 }, organization: pierHoldings }));
    await succeeds(result);

    expect(row(client, 6)).toMatchObject({ organization_id: 2, organization: pierHoldings });
    expect(client.getQueryData(keys.contact(6))).toBeUndefined();
  });

  it('puts the contact back when the save fails (SH6)', async () => {
    fakeApi({ 'PATCH /api/contacts/5': reply(404, { detail: 'Contact not found' }) });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useEditContact(), { wrapper });

    act(() => result.current.mutate({ id: 5, body: { name: 'Maya Chen-Park' }, organization: null }));
    await fails(result);

    expect(listed(client)).toEqual(firstPage);
    expect(detail(client)).toEqual(mayaDetail);
    expect(sayError).toHaveBeenCalledWith("Couldn't save the contact. It no longer exists.");
  });
});

describe('deleting a contact', () => {
  it('takes the contact off the table at once, and forgets its page and timeline', async () => {
    const requests = fakeApi({ 'DELETE /api/contacts/5': undefined });
    const { client, wrapper } = setup();
    client.setQueryData(keys.timeline('contacts', 5), { pages: [], pageParams: [] });
    const { result } = renderHook(() => useDeleteContact(), { wrapper });

    act(() => result.current.mutate({ id: 5, name: 'Maya Chen' }));
    await succeeds(result);

    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual(['DELETE /api/contacts/5']);
    expect(listed(client)).toMatchObject({ items: [omar], total: 1 });
    expect(detail(client)).toBeUndefined();
    expect(client.getQueryData(keys.timeline('contacts', 5))).toBeUndefined();
    expect(say).toHaveBeenCalledWith({ title: 'Contact deleted.', detail: 'Maya Chen' });
  });

  it('puts the contact back when the delete fails (SH6)', async () => {
    fakeApi({ 'DELETE /api/contacts/5': reply(409, { detail: 'Busy' }) });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useDeleteContact(), { wrapper });

    act(() => result.current.mutate({ id: 5, name: 'Maya Chen' }));
    await fails(result);

    expect(listed(client)).toEqual(firstPage);
    expect(detail(client)).toEqual(mayaDetail);
    expect(sayError).toHaveBeenCalledWith(
      "Couldn't delete the contact. Check that Accountable is still running, then try again.",
    );
  });
});
