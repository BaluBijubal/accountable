import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { Contact } from '../api/types';
import { fakeApi, reply } from '../test/fakeApi';
import { renderWithApp } from '../test/render';
import { Contacts } from './Contacts';
import { asked, contactPage, holdPosts, maya, rowOf, tom } from '../test/records';

const counts = { all: 1_234, lead: 700, qualified: 300, customer: 234 };
const none = { all: 0, lead: 0, qualified: 0, customer: 0 };

describe('the contacts table (TB1, TB7)', () => {
  it('shows each contact with their organization, job title, email, phone and status', async () => {
    fakeApi({ 'GET /api/contacts': contactPage([maya, tom], 2, counts) });
    renderWithApp(<Contacts />, '/contacts');

    const row = await rowOf('Maya Chen');
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Name',
      'Organization',
      'Job title',
      'Email',
      'Phone',
      'Status',
      'Actions',
    ]);
    expect(within(row).getByRole('link', { name: 'Maya Chen' })).toHaveAttribute('href', '/contacts/5');
    expect(within(row).getByRole('link', { name: 'Brightwater Clinics' })).toHaveAttribute('href', '/organizations/1');
    expect(
      within(row)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual([
      'Maya Chen',
      'Brightwater Clinics',
      'Head of Operations',
      'maya@brightwater.example',
      '+1 555 0100',
      'Customer',
      '',
    ]);
  });

  it('says "No organization" and None for what a contact is missing', async () => {
    fakeApi({ 'GET /api/contacts': contactPage([maya, tom], 2, counts) });
    renderWithApp(<Contacts />, '/contacts');

    const row = await rowOf('Tom Reyes');
    expect(
      within(row)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['Tom Reyes', 'No organization', 'None', 'None', 'None', 'Lead', '']);
  });

  it("says when the contacts couldn't be loaded", async () => {
    fakeApi({ 'GET /api/contacts': reply(500, { detail: 'The database is locked' }) });
    renderWithApp(<Contacts />, '/contacts');
    expect(await screen.findByRole('heading', { name: "Couldn't load the contacts" })).toBeInTheDocument();
  });
});

describe('the status filter (TB6)', () => {
  it('offers All, Lead, Qualified and Customer, each with its count', async () => {
    fakeApi({ 'GET /api/contacts': contactPage([maya, tom], 1_234, counts) });
    renderWithApp(<Contacts />, '/contacts');
    await rowOf('Maya Chen');

    const filter = screen.getByRole('radiogroup', { name: 'Status' });
    const options = within(filter).getAllByRole('radio');
    expect(options.map((o) => o.textContent)).toEqual(['All1,234', 'Lead700', 'Qualified300', 'Customer234']);
    expect(within(filter).getByRole('radio', { name: /^All/ })).toHaveAttribute('aria-checked', 'true');
  });

  it('asks for the chosen status with the search, from the first page', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({ 'GET /api/contacts': contactPage([maya], 1, counts) });
    const { router } = renderWithApp(<Contacts />, '/contacts?q=chen&page=2');
    await rowOf('Maya Chen');

    await user.click(screen.getByRole('radio', { name: /^Customer/ }));
    await waitFor(() =>
      expect(asked(requests)).toContain('GET /api/contacts?q=chen&sort=name&dir=asc&page=1&status=customer'),
    );
    expect(screen.getByRole('radio', { name: /^Customer/ })).toHaveAttribute('aria-checked', 'true');
    expect(router.state.location.search).toBe('?q=chen&status=customer');
  });

  it('says there are no customers yet when that status has none', async () => {
    fakeApi({ 'GET /api/contacts': contactPage([], 0, none) });
    renderWithApp(<Contacts />, '/contacts?status=customer');
    expect(await screen.findByRole('heading', { name: 'No customers yet' })).toBeInTheDocument();
  });
});

describe('searching and sorting (TB2, TB3, TB8)', () => {
  it('sorts by organization when its heading is clicked', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({ 'GET /api/contacts': contactPage([maya, tom], 2, counts) });
    renderWithApp(<Contacts />, '/contacts');
    await rowOf('Maya Chen');

    expect(asked(requests)).toEqual(['GET /api/contacts?sort=name&dir=asc&page=1']);
    await user.click(screen.getByRole('button', { name: 'Organization' }));
    await waitFor(() => expect(asked(requests)).toContain('GET /api/contacts?sort=organization&dir=asc&page=1'));
  });

  it('says when no contacts match the search', async () => {
    fakeApi({ 'GET /api/contacts': contactPage([], 0, none) });
    renderWithApp(<Contacts />, '/contacts?q=zed');

    const empty = await screen.findByRole('heading', { name: 'No contacts match "zed"' });
    expect(within(empty.parentElement!).getByRole('button', { name: 'Clear search' })).toBeInTheDocument();
  });

  it('says there are no contacts yet, and offers Add contact', async () => {
    const user = userEvent.setup({ delay: null });
    fakeApi({ 'GET /api/contacts': contactPage([], 0, none) });
    renderWithApp(<Contacts />, '/contacts');

    const empty = await screen.findByRole('heading', { name: 'No contacts yet' });
    await user.click(within(empty.parentElement!).getByRole('button', { name: 'Add contact' }));
    expect(await screen.findByRole('dialog', { name: 'Add contact' })).toBeInTheDocument();
  });
});

describe('adding, editing and deleting a contact (TB5, DE1, FM8)', () => {
  it("Edit opens the contact's form with their details filled in", async () => {
    const user = userEvent.setup({ delay: null });
    fakeApi({ 'GET /api/contacts': contactPage([maya, tom], 2, counts) });
    renderWithApp(<Contacts />, '/contacts');

    const row = await rowOf('Maya Chen');
    await user.click(within(row).getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit contact' });
    expect(within(dialog).getByLabelText(/^Name/)).toHaveValue('Maya Chen');
    expect(within(dialog).getByLabelText(/^Organization/)).toHaveTextContent('Brightwater Clinics');
  });

  it('Delete asks first, says what happens to their deals and activities, then takes them off the table', async () => {
    const user = userEvent.setup({ delay: null });
    let rows: Contact[] = [maya, tom];
    const requests = fakeApi({
      'GET /api/contacts': () => contactPage(rows, rows.length, counts),
      'GET /api/contacts/5/delete-impact': { deals: 2, activities: 5 },
      'DELETE /api/contacts/5': () => {
        rows = [tom];
      },
    });
    renderWithApp(<Contacts />, '/contacts');

    const row = await rowOf('Maya Chen');
    await user.click(within(row).getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Delete Maya Chen?');
    expect(dialog).toHaveTextContent('The 2 deals with Maya Chen as main contact will be kept, with no main contact.');
    expect(dialog).toHaveTextContent('The 5 activities logged on Maya Chen will be deleted.');

    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByText('Maya Chen')).not.toBeInTheDocument());
    expect(asked(requests)).toContain('DELETE /api/contacts/5');
  });

  it('shows a new contact at the top of the table at once, and links to them once saved', async () => {
    const user = userEvent.setup({ delay: null });
    let rows: Contact[] = [maya];
    fakeApi({
      'GET /api/contacts': () => contactPage(rows, rows.length, counts),
      'POST /api/contacts': () => {
        const added: Contact = { ...tom, id: 8, name: 'Ana Silva' };
        rows = [added, ...rows];
        return added;
      },
    });
    const release = holdPosts();
    renderWithApp(<Contacts />, '/contacts');
    await rowOf('Maya Chen');

    await user.click(screen.getByRole('button', { name: 'Add contact' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add contact' });
    await user.type(within(dialog).getByLabelText(/^Name/), 'Ana Silva');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    const added = await rowOf('Ana Silva');
    expect(within(added).queryByRole('link', { name: 'Ana Silva' })).not.toBeInTheDocument();
    expect(within(added).queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();

    release();
    expect(await screen.findByRole('link', { name: 'Ana Silva' })).toHaveAttribute('href', '/contacts/8');
  });
});
