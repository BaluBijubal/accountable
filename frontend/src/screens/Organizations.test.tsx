import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { OrganizationRow } from '../api/types';
import { fakeApi, reply } from '../test/fakeApi';
import { renderWithApp } from '../test/render';
import { Organizations } from './Organizations';
import { asked, brightwater, brightwaterDetail, halden, holdPosts, rowOf, tablePage } from '../test/records';

const industries = { 'GET /api/organizations/industries': ['Healthcare', 'Logistics'] };

describe('the organizations table (TB1)', () => {
  it('shows each organization with its industry, website, contacts, open deals and open value', async () => {
    fakeApi({ 'GET /api/organizations': tablePage([brightwater, halden], 2, 1) });
    renderWithApp(<Organizations />, '/organizations');

    const row = await rowOf('Brightwater Clinics');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Organizations · 2');
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Name',
      'Industry',
      'Website',
      'Contacts',
      'Open deals',
      'Open value',
      'Actions',
    ]);
    expect(within(row).getByRole('link', { name: 'Brightwater Clinics' })).toHaveAttribute('href', '/organizations/1');
    const website = within(row).getByRole('link', { name: 'brightwater.example' });
    expect(website).toHaveAttribute('href', 'https://www.brightwater.example/');
    expect(website).toHaveAttribute('target', '_blank');
    expect(
      within(row)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['Brightwater Clinics', 'Healthcare', 'brightwater.example', '4', '3', '$42,000', '']);
  });

  it('says None where an organization has no industry or website', async () => {
    fakeApi({ 'GET /api/organizations': tablePage([brightwater, halden], 2, 1) });
    renderWithApp(<Organizations />, '/organizations');

    const row = await rowOf('Halden Freight');
    expect(
      within(row)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['Halden Freight', 'None', 'None', '0', '0', '$0', '']);
  });

  it("says when the organizations couldn't be loaded", async () => {
    fakeApi({ 'GET /api/organizations': reply(500, { detail: 'The database is locked' }) });
    renderWithApp(<Organizations />, '/organizations');
    expect(await screen.findByRole('heading', { name: "Couldn't load the organizations" })).toBeInTheDocument();
  });
});

describe('searching, sorting and paging (TB2 to TB4)', () => {
  it('asks for the organizations by name, from A to Z', async () => {
    const requests = fakeApi({ 'GET /api/organizations': tablePage([brightwater], 1, 1) });
    renderWithApp(<Organizations />, '/organizations');

    await rowOf('Brightwater Clinics');
    expect(asked(requests)).toContain('GET /api/organizations?sort=name&dir=asc&page=1');
    expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveAttribute('aria-sort', 'ascending');
  });

  it('sorts by open value when its heading is clicked, then the other way', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({ 'GET /api/organizations': tablePage([brightwater], 1, 1) });
    renderWithApp(<Organizations />, '/organizations');
    await rowOf('Brightwater Clinics');

    await user.click(screen.getByRole('button', { name: 'Open value' }));
    await waitFor(() => expect(asked(requests)).toContain('GET /api/organizations?sort=open_value&dir=asc&page=1'));
    await user.click(screen.getByRole('button', { name: 'Open value' }));
    await waitFor(() => expect(asked(requests)).toContain('GET /api/organizations?sort=open_value&dir=desc&page=1'));
  });

  it('goes to the page whose number is clicked', async () => {
    const user = userEvent.setup({ delay: null });
    fakeApi({
      'GET /api/organizations?sort=name&dir=asc&page=1': tablePage([brightwater], 60, 1),
      'GET /api/organizations?sort=name&dir=asc&page=3': tablePage([halden], 60, 3),
    });
    const { router } = renderWithApp(<Organizations />, '/organizations');
    await rowOf('Brightwater Clinics');

    await user.click(screen.getByRole('button', { name: 'Page 3' }));
    expect(await rowOf('Halden Freight')).toBeInTheDocument();
    expect(screen.getByText('51–60 of 60')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?page=3');
  });

  it('says when nothing matches the search, and Clear search shows every organization again', async () => {
    const user = userEvent.setup({ delay: null });
    fakeApi({
      'GET /api/organizations?q=zzz&sort=name&dir=asc&page=1': tablePage([], 0, 1),
      'GET /api/organizations': tablePage([brightwater, halden], 2, 1),
    });
    renderWithApp(<Organizations />, '/organizations');
    await rowOf('Brightwater Clinics');

    await user.type(screen.getByRole('searchbox', { name: 'Search organizations' }), 'zzz');
    const none = await screen.findByRole('heading', { name: 'No organizations match "zzz"' });
    await user.click(within(none.parentElement!).getByRole('button', { name: 'Clear search' }));
    expect(await rowOf('Halden Freight')).toBeInTheDocument();
  });

  it('says there are no organizations yet, and offers Add organization', async () => {
    const user = userEvent.setup({ delay: null });
    fakeApi({ 'GET /api/organizations': tablePage([], 0, 1), ...industries });
    renderWithApp(<Organizations />, '/organizations');

    const empty = await screen.findByRole('heading', { name: 'No organizations yet' });
    await user.click(within(empty.parentElement!).getByRole('button', { name: 'Add organization' }));
    expect(await screen.findByRole('dialog', { name: 'Add organization' })).toBeInTheDocument();
  });
});

describe('adding, editing and deleting an organization (TB5, DE1, FM8)', () => {
  it('Edit fetches the organization, then opens its form with the notes filled in', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({
      'GET /api/organizations': tablePage([brightwater, halden], 2, 1),
      'GET /api/organizations/1': brightwaterDetail,
      ...industries,
    });
    renderWithApp(<Organizations />, '/organizations');

    const row = await rowOf('Brightwater Clinics');
    await user.click(within(row).getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit organization' });
    expect(within(dialog).getByLabelText(/^Name/)).toHaveValue('Brightwater Clinics');
    expect(within(dialog).getByLabelText('Notes')).toHaveValue('Renews every January.');
    expect(asked(requests)).toContain('GET /api/organizations/1');
  });

  it('Delete asks first, says what happens to its contacts and deals, then takes it off the table', async () => {
    const user = userEvent.setup({ delay: null });
    let rows: OrganizationRow[] = [brightwater, halden];
    const requests = fakeApi({
      'GET /api/organizations': () => tablePage(rows, rows.length, 1),
      'GET /api/organizations/1/delete-impact': { contacts: 4, deals: 6 },
      'DELETE /api/organizations/1': () => {
        rows = [halden];
      },
    });
    renderWithApp(<Organizations />, '/organizations');

    const row = await rowOf('Brightwater Clinics');
    await user.click(within(row).getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Delete Brightwater Clinics?');
    expect(dialog).toHaveTextContent('Its 4 contacts and 6 deals will be kept, with no organization.');

    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByText('Brightwater Clinics')).not.toBeInTheDocument());
    expect(asked(requests)).toContain('DELETE /api/organizations/1');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Organizations · 1');
  });

  it('shows a new organization at the top of the table at once, and links to it once it is saved', async () => {
    const user = userEvent.setup({ delay: null });
    let rows: OrganizationRow[] = [brightwater];
    fakeApi({
      'GET /api/organizations': () => tablePage(rows, rows.length, 1),
      'POST /api/organizations': () => {
        rows = [{ ...halden, id: 7, name: 'Northwind Labs' }, ...rows];
        return { ...brightwaterDetail, id: 7, name: 'Northwind Labs' };
      },
      ...industries,
    });
    const release = holdPosts();
    renderWithApp(<Organizations />, '/organizations');
    await rowOf('Brightwater Clinics');

    await user.click(screen.getByRole('button', { name: 'Add organization' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add organization' });
    await user.type(within(dialog).getByLabelText(/^Name/), 'Northwind Labs');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    const added = await rowOf('Northwind Labs');
    expect(within(added).queryByRole('link', { name: 'Northwind Labs' })).not.toBeInTheDocument();
    expect(within(added).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();

    release();
    expect(await screen.findByRole('link', { name: 'Northwind Labs' })).toHaveAttribute('href', '/organizations/7');
  });
});
