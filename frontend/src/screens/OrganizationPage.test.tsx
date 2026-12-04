import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { OrganizationDetail } from '../api/types';
import { fakeApi, reply } from '../test/fakeApi';
import { renderWithApp } from '../test/render';
import { OrganizationPage } from './OrganizationPage';
import { Organizations } from './Organizations';
import {
  asked,
  brightwaterDetail,
  callWithMaya,
  halden,
  noTimeline,
  summary,
  tablePage,
  tracking,
} from '../test/records';

/** The page at its real address, with the Organizations table it goes back to. */
function openAt(path: string) {
  return renderWithApp(
    <Routes>
      <Route path="/organizations/:id" element={<OrganizationPage />} />
      <Route path="/organizations" element={<Organizations />} />
    </Routes>,
    path,
  );
}

const brightwaterApi = {
  'GET /api/organizations/1': brightwaterDetail,
  'GET /api/organizations/1/timeline': callWithMaya,
  'GET /api/organizations/industries': ['Healthcare'],
};

/** Just added: one deal with no close date, and nothing else. */
const haldenDetail: OrganizationDetail = {
  ...brightwaterDetail,
  id: 2,
  name: 'Halden Freight',
  website: null,
  industry: null,
  notes: null,
  open_count: 1,
  open_value: 7_200,
  won_value: 0,
  contacts: [],
  deals: [summary(tracking)],
};

const region = (name: string) => screen.getByRole('region', { name });

describe("an organization's page (RP1)", () => {
  it('shows its name, industry, website and notes, with a link back to Organizations', async () => {
    fakeApi(brightwaterApi);
    openAt('/organizations/1');

    expect(await screen.findByRole('heading', { level: 1, name: 'Brightwater Clinics' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Organizations' })).toHaveAttribute('href', '/organizations');
    const details = region('Details');
    const website = within(details).getByRole('link', { name: 'brightwater.example' });
    expect(website).toHaveAttribute('href', 'https://www.brightwater.example/');
    expect(website).toHaveAttribute('target', '_blank');
    expect(details).toHaveTextContent('Healthcare');
    expect(details).toHaveTextContent('Renews every January.');
    expect(within(details).getByText('Added').nextSibling).toHaveTextContent('Robin Voss · Nov 1, 2026');
    expect(within(details).getByText('Last changed').nextSibling).toHaveTextContent('Tess Marsh · Nov 1, 2026');
  });

  it('shows its open pipeline and its revenue won over all time', async () => {
    fakeApi(brightwaterApi);
    openAt('/organizations/1');

    const pipeline = (await screen.findByText('Open pipeline')).parentElement!;
    expect(pipeline).toHaveTextContent('$42,000');
    expect(pipeline).toHaveTextContent('3 open deals');
    const won = screen.getByText('Revenue won').parentElement!;
    expect(won).toHaveTextContent('$120,000');
    expect(won).toHaveTextContent('All time');
  });

  it('lists its contacts with their job titles and status, each opening their page', async () => {
    fakeApi(brightwaterApi);
    openAt('/organizations/1');

    await screen.findByRole('heading', { level: 1, name: 'Brightwater Clinics' });
    const contacts = region('Contacts');
    expect(contacts).toHaveTextContent('2 contacts');
    const [maya, tom] = within(contacts).getAllByRole('listitem');
    expect(within(maya).getByRole('link', { name: 'Maya Chen' })).toHaveAttribute('href', '/contacts/5');
    expect(maya).toHaveTextContent('Head of Operations');
    expect(maya).toHaveTextContent('Customer');
    expect(within(tom).getByRole('link', { name: 'Tom Reyes' })).toHaveAttribute('href', '/contacts/6');
    expect(tom).toHaveTextContent('No job title');
    expect(tom).toHaveTextContent('Lead');
  });

  it('lists its deals with their stage, value, close date and Late', async () => {
    fakeApi(brightwaterApi);
    openAt('/organizations/1');

    await screen.findByRole('heading', { level: 1, name: 'Brightwater Clinics' });
    const deals = region('Deals');
    expect(deals).toHaveTextContent('2 deals');
    const [late, won] = within(deals).getAllByRole('listitem');
    expect(within(late).getByRole('link', { name: 'Brightwater annual subscription' })).toHaveAttribute(
      'href',
      '/deals/3',
    );
    for (const text of ['Proposal', '$18,500', 'Late', 'Nov 20, 2026']) expect(late).toHaveTextContent(text);
    for (const text of ['Fleet tracking pilot', 'Won', '$7,200', 'Oct 2, 2026']) expect(won).toHaveTextContent(text);
    expect(within(won).queryByText('Late')).not.toBeInTheDocument();
  });

  it('shows the timeline of its contacts and deals, saying where each entry was logged', async () => {
    fakeApi(brightwaterApi);
    openAt('/organizations/1');

    const timeline = await screen.findByRole('region', { name: 'Timeline' });
    expect(await within(timeline).findByText('Called about the renewal')).toBeInTheDocument();
    expect(within(timeline).getByRole('link', { name: 'with Maya Chen' })).toHaveAttribute('href', '/contacts/5');
  });

  it('says None and "No contacts yet" for what a new organization is missing', async () => {
    fakeApi({ 'GET /api/organizations/2': haldenDetail, 'GET /api/organizations/2/timeline': noTimeline });
    openAt('/organizations/2');

    await screen.findByRole('heading', { level: 1, name: 'Halden Freight' });
    expect(within(region('Details')).getAllByText('None')).toHaveLength(3);
    expect(region('Contacts')).toHaveTextContent('No contacts yet.');
    expect(screen.getByText('Open pipeline').parentElement).toHaveTextContent('1 open deal');
    const [deal] = within(region('Deals')).getAllByRole('listitem');
    expect(deal).toHaveTextContent('Fleet tracking pilot');
    expect(deal).toHaveTextContent('$7,200');
    expect(await screen.findByText('No activity yet')).toBeInTheDocument();
  });
});

describe('adding and editing from the page (RP1)', () => {
  it('Add contact starts with this organization filled in', async () => {
    const user = userEvent.setup({ delay: null });
    fakeApi(brightwaterApi);
    openAt('/organizations/1');

    await user.click(await screen.findByRole('button', { name: 'Add contact' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add contact' });
    expect(within(dialog).getByLabelText(/^Organization/)).toHaveTextContent('Brightwater Clinics');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('Add deal starts with this organization filled in', async () => {
    const user = userEvent.setup({ delay: null });
    fakeApi(brightwaterApi);
    openAt('/organizations/1');

    await user.click(await screen.findByRole('button', { name: 'Add deal' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add deal' });
    expect(within(dialog).getByLabelText(/^Organization/)).toHaveTextContent('Brightwater Clinics');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it("Edit opens the organization's form with its details", async () => {
    const user = userEvent.setup({ delay: null });
    fakeApi(brightwaterApi);
    openAt('/organizations/1');

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit organization' });
    expect(within(dialog).getByLabelText(/^Name/)).toHaveValue('Brightwater Clinics');
    expect(within(dialog).getByLabelText('Notes')).toHaveValue('Renews every January.');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('deleting from the page (DE1, DE3)', () => {
  it('asks first, then deletes it and goes back to the Organizations table', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({
      ...brightwaterApi,
      'GET /api/organizations/1/delete-impact': { contacts: 2, deals: 1 },
      'DELETE /api/organizations/1': undefined,
      'GET /api/organizations': tablePage([halden], 1, 1),
    });
    const { router } = openAt('/organizations/1');

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Delete Brightwater Clinics?');
    expect(dialog).toHaveTextContent('Its 2 contacts and 1 deal will be kept, with no organization.');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('heading', { level: 1, name: /^Organizations/ })).toHaveTextContent(
      'Organizations · 1',
    );
    expect(router.state.location.pathname).toBe('/organizations');
    await waitFor(() => expect(asked(requests)).toContain('DELETE /api/organizations/1'));
    expect(asked(requests).filter((r) => r === 'GET /api/organizations/1')).toHaveLength(1);
  });
});

describe('an organization that is not there (SH4)', () => {
  it('says the organization no longer exists, with a link back to Organizations', async () => {
    fakeApi({ 'GET /api/organizations/9': reply(404, { detail: 'Organization not found' }) });
    openAt('/organizations/9');

    expect(await screen.findByRole('heading', { name: 'This organization no longer exists' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Organizations' })).toHaveAttribute('href', '/organizations');
  });

  it('says the same for an address that is not a record number', async () => {
    fakeApi({});
    openAt('/organizations/brightwater');
    expect(await screen.findByRole('heading', { name: 'This organization no longer exists' })).toBeInTheDocument();
  });

  it("says when the organization couldn't be loaded", async () => {
    fakeApi({ 'GET /api/organizations/1': reply(500, { detail: 'The database is locked' }) });
    openAt('/organizations/1');
    expect(await screen.findByRole('heading', { name: "Couldn't load the organization" })).toBeInTheDocument();
  });
});
