import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { Deal } from '../api/types';
import { fakeApi, reply } from '../test/fakeApi';
import { renderWithApp } from '../test/render';
import { Deals } from './Deals';
import { asked, holdPosts, rowOf, subscription, tablePage, tracking } from '../test/records';

describe('the deals table (TB1, TB7)', () => {
  it('shows each deal with its organization, main contact, stage, value, probability and close date', async () => {
    fakeApi({ 'GET /api/deals': tablePage([subscription, tracking], 2, 1) });
    renderWithApp(<Deals />, '/deals');

    const row = await rowOf('Brightwater annual subscription');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Deals · 2');
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Name',
      'Organization',
      'Main contact',
      'Stage',
      'Value',
      'Probability',
      'Close date',
      'Actions',
    ]);
    expect(within(row).getByRole('link', { name: 'Brightwater annual subscription' })).toHaveAttribute(
      'href',
      '/deals/3',
    );
    expect(within(row).getByRole('link', { name: 'Brightwater Clinics' })).toHaveAttribute('href', '/organizations/1');
    expect(within(row).getByRole('link', { name: 'Maya Chen' })).toHaveAttribute('href', '/contacts/5');
    for (const text of ['Proposal', '$18,500', '50%', 'Nov 20, 2026']) expect(row).toHaveTextContent(text);
    expect(within(row).getByText('Late')).toBeInTheDocument();
  });

  it('says when a link was cleared, and None when there is no close date', async () => {
    fakeApi({ 'GET /api/deals': tablePage([subscription, tracking], 2, 1) });
    renderWithApp(<Deals />, '/deals');

    const row = await rowOf('Fleet tracking pilot');
    for (const text of ['No organization', 'No contact', 'New', '$7,200', '10%', 'None']) {
      expect(row).toHaveTextContent(text);
    }
    expect(within(row).queryByText('Late')).not.toBeInTheDocument();
  });

  it('shows no Late chip beside a close date that has not passed', async () => {
    const onTime: Deal = { ...subscription, id: 7, name: 'Clinic expansion', close_date: '2027-01-15', is_late: false };
    fakeApi({ 'GET /api/deals': tablePage([onTime], 1, 1) });
    renderWithApp(<Deals />, '/deals');

    const row = await rowOf('Clinic expansion');
    expect(row).toHaveTextContent('Jan 15, 2027');
    expect(within(row).queryByText('Late')).not.toBeInTheDocument();
  });

  it("says when the deals couldn't be loaded", async () => {
    fakeApi({ 'GET /api/deals': reply(500, { detail: 'The database is locked' }) });
    renderWithApp(<Deals />, '/deals');
    expect(await screen.findByRole('heading', { name: "Couldn't load the deals" })).toBeInTheDocument();
  });
});

describe('searching, sorting and paging (TB2 to TB4, SH2)', () => {
  it('asks for the soonest close dates first, and marks that column as sorted', async () => {
    const requests = fakeApi({ 'GET /api/deals': tablePage([subscription], 1, 1) });
    renderWithApp(<Deals />, '/deals');

    await rowOf('Brightwater annual subscription');
    expect(asked(requests)).toEqual(['GET /api/deals?sort=close_date&dir=asc&page=1']);
    expect(screen.getByRole('columnheader', { name: 'Close date' })).toHaveAttribute('aria-sort', 'ascending');
  });

  it('takes the search, sort and page from the address', async () => {
    const requests = fakeApi({ 'GET /api/deals': tablePage([subscription], 30, 2) });
    renderWithApp(<Deals />, '/deals?q=acme&sort=value&dir=desc&page=2');

    await rowOf('Brightwater annual subscription');
    expect(asked(requests)).toEqual(['GET /api/deals?q=acme&sort=value&dir=desc&page=2']);
    expect(screen.getByRole('searchbox', { name: 'Search deals' })).toHaveValue('acme');
    expect(screen.getByRole('columnheader', { name: 'Value' })).toHaveAttribute('aria-sort', 'descending');
    expect(screen.getByText('26–30 of 30')).toBeInTheDocument();
  });

  it('sorts by a heading when it is clicked, and reverses the order on a second click', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({ 'GET /api/deals': tablePage([subscription], 30, 1) });
    const { router } = renderWithApp(<Deals />, '/deals?page=2');
    await rowOf('Brightwater annual subscription');

    await user.click(screen.getByRole('button', { name: 'Name' }));
    await waitFor(() => expect(asked(requests)).toContain('GET /api/deals?sort=name&dir=asc&page=1'));
    expect(router.state.location.search).toBe('?sort=name');

    await user.click(screen.getByRole('button', { name: 'Name' }));
    await waitFor(() => expect(asked(requests)).toContain('GET /api/deals?sort=name&dir=desc&page=1'));
    expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveAttribute('aria-sort', 'descending');
  });

  it('searches shortly after typing stops, from the first page', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({ 'GET /api/deals': tablePage([subscription], 1, 1) });
    renderWithApp(<Deals />, '/deals?page=3');
    await rowOf('Brightwater annual subscription');

    await user.type(screen.getByRole('searchbox', { name: 'Search deals' }), 'acme');
    await waitFor(() => expect(asked(requests)).toContain('GET /api/deals?q=acme&sort=close_date&dir=asc&page=1'));
  });

  it('moves to the next page and back', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({
      'GET /api/deals?sort=close_date&dir=asc&page=1': tablePage([subscription], 60, 1),
      'GET /api/deals?sort=close_date&dir=asc&page=2': tablePage([tracking], 60, 2),
    });
    const { router } = renderWithApp(<Deals />, '/deals');
    expect(await screen.findByText('1–25 of 60')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('26–50 of 60')).toBeInTheDocument();
    expect(await rowOf('Fleet tracking pilot')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?page=2');

    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(await screen.findByText('1–25 of 60')).toBeInTheDocument();
    expect(asked(requests)).toHaveLength(2);
  });
});

describe('when there are no deals to show (TB8)', () => {
  it('says there are no deals yet, and offers Add deal', async () => {
    const user = userEvent.setup({ delay: null });
    fakeApi({ 'GET /api/deals': tablePage([], 0, 1) });
    renderWithApp(<Deals />, '/deals');

    const empty = await screen.findByRole('heading', { name: 'No deals yet' });
    await user.click(within(empty.parentElement!).getByRole('button', { name: 'Add deal' }));
    expect(await screen.findByRole('dialog', { name: 'Add deal' })).toBeInTheDocument();
  });

  it('says no deals match the search, and Clear search shows them all again', async () => {
    const user = userEvent.setup({ delay: null });
    fakeApi({
      'GET /api/deals?q=acme&sort=close_date&dir=asc&page=1': tablePage([], 0, 1),
      'GET /api/deals': tablePage([subscription, tracking], 2, 1),
    });
    const { router } = renderWithApp(<Deals />, '/deals?q=acme');

    const none = await screen.findByRole('heading', { name: 'No deals match "acme"' });
    await user.click(within(none.parentElement!).getByRole('button', { name: 'Clear search' }));
    expect(await rowOf('Fleet tracking pilot')).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Search deals' })).toHaveValue('');
    expect(router.state.location.search).toBe('');
  });
});

describe('adding, editing and deleting a deal (TB5, DE1, FM8)', () => {
  it("Edit opens the deal's form with its details filled in", async () => {
    const user = userEvent.setup({ delay: null });
    fakeApi({ 'GET /api/deals': tablePage([subscription, tracking], 2, 1) });
    renderWithApp(<Deals />, '/deals');

    const row = await rowOf('Brightwater annual subscription');
    await user.click(within(row).getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit deal' });
    expect(within(dialog).getByLabelText(/^Name/)).toHaveValue('Brightwater annual subscription');
  });

  it('Delete asks first, says what goes with the deal, then takes it off the table', async () => {
    const user = userEvent.setup({ delay: null });
    let rows: Deal[] = [subscription, tracking];
    const requests = fakeApi({
      'GET /api/deals': () => tablePage(rows, rows.length, 1),
      'GET /api/deals/3/delete-impact': { activities: 5 },
      'DELETE /api/deals/3': () => {
        rows = [tracking];
      },
    });
    renderWithApp(<Deals />, '/deals');

    const row = await rowOf('Brightwater annual subscription');
    await user.click(within(row).getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Delete Brightwater annual subscription?');
    expect(dialog).toHaveTextContent('Its 5 activities will be deleted.');

    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByText('Brightwater annual subscription')).not.toBeInTheDocument());
    expect(asked(requests)).toContain('DELETE /api/deals/3');
    expect(screen.getByRole('row', { name: /Fleet tracking pilot/ })).toBeInTheDocument();
  });

  it('shows a new deal at the top of the table at once, and links to it once it is saved', async () => {
    const user = userEvent.setup({ delay: null });
    let rows: Deal[] = [subscription];
    fakeApi({
      'GET /api/deals': () => tablePage(rows, rows.length, 1),
      'GET /api/organizations/options': [{ id: 1, name: 'Brightwater Clinics' }],
      'POST /api/deals': () => {
        const added: Deal = { ...subscription, id: 9, name: 'Clinic expansion', value: 5_000, stage: 'new' };
        rows = [added, ...rows];
        return added;
      },
    });
    const release = holdPosts();
    renderWithApp(<Deals />, '/deals');
    await rowOf('Brightwater annual subscription');

    await user.click(screen.getByRole('button', { name: 'Add deal' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add deal' });
    await user.type(within(dialog).getByLabelText(/^Name/), 'Clinic expansion');
    await user.click(within(dialog).getByLabelText(/^Organization/));
    await user.click(await screen.findByRole('option', { name: 'Brightwater Clinics' }));
    await user.type(within(dialog).getByLabelText(/^Value/), '5000');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    const added = await rowOf('Clinic expansion');
    expect(within(added).queryByRole('link', { name: 'Clinic expansion' })).not.toBeInTheDocument();
    expect(within(added).queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();

    release();
    expect(await screen.findByRole('link', { name: 'Clinic expansion' })).toHaveAttribute('href', '/deals/9');
  });
});
