import { describe, expect, it } from 'vitest';
import { fakeApi } from '../test/fakeApi';
import { keys, type TableParams } from './keys';
import { prefetchSection } from './prefetch';
import { makeQueryClient } from './queryClient';

const DASHBOARD = { recent: [] };
const PIPELINE = { columns: [] };
const ORGANIZATIONS = { items: [{ id: 1, name: 'Harbor Foods' }], total: 1 };
const CONTACTS = { items: [{ id: 5, name: 'Maya Chen' }], total: 1 };
const DEALS = { items: [{ id: 3, name: 'Harbor renewal' }], total: 1 };

function backend() {
  return fakeApi({
    'GET /api/dashboard': DASHBOARD,
    'GET /api/pipeline': PIPELINE,
    'GET /api/organizations': ORGANIZATIONS,
    'GET /api/contacts': CONTACTS,
    'GET /api/deals': DEALS,
  });
}

/** What a table screen asks for with nothing in the address. */
const firstPage = (sort: string): TableParams => ({ q: '', sort, dir: 'asc', page: 1, status: '' });

describe('fetching a section before it opens', () => {
  it.each([
    ['/', '/api/dashboard', keys.dashboard, DASHBOARD],
    ['/pipeline', '/api/pipeline', keys.pipeline, PIPELINE],
    [
      '/organizations',
      '/api/organizations?sort=name&dir=asc&page=1',
      keys.organizationList(firstPage('name')),
      ORGANIZATIONS,
    ],
    ['/contacts', '/api/contacts?sort=name&dir=asc&page=1', keys.contactList(firstPage('name')), CONTACTS],
    ['/deals', '/api/deals?sort=close_date&dir=asc&page=1', keys.dealList(firstPage('close_date')), DEALS],
  ])('puts the data for %s where its screen reads it', async (to, path, key, data) => {
    const requests = backend();
    const client = makeQueryClient();
    await prefetchSection(client, to);
    expect(requests.map((r) => r.path)).toEqual([path]);
    expect(client.getQueryData(key)).toEqual(data);
  });

  it('does not fetch again while the data is fresh', async () => {
    const requests = backend();
    const client = makeQueryClient();
    await prefetchSection(client, '/deals');
    await prefetchSection(client, '/deals');
    expect(requests).toHaveLength(1);
  });

  it('fetches nothing for an address that is not a section', async () => {
    const requests = backend();
    await prefetchSection(makeQueryClient(), '/deals/3');
    expect(requests).toHaveLength(0);
  });
});
