import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { ContactDetail } from '../api/types';
import { fakeApi, reply } from '../test/fakeApi';
import { renderWithApp } from '../test/render';
import { ContactPage } from './ContactPage';
import { Contacts } from './Contacts';
import { asked, callWithMaya, contactPage, mayaDetail, noTimeline, tom, who } from '../test/records';

/** The page at its real address, with the Contacts table it goes back to. */
function openAt(path: string) {
  return renderWithApp(
    <Routes>
      <Route path="/contacts/:id" element={<ContactPage />} />
      <Route path="/contacts" element={<Contacts />} />
    </Routes>,
    path,
  );
}

const mayaApi = { 'GET /api/contacts/5': mayaDetail, 'GET /api/contacts/5/timeline': callWithMaya };

const tomDetail: ContactDetail = { ...tom, ...who, deals: [] };

const region = (name: string) => screen.getByRole('region', { name });

describe("a contact's page (RP2)", () => {
  it('shows their name, status, organization and details, with a link back to Contacts', async () => {
    fakeApi(mayaApi);
    openAt('/contacts/5');

    const name = await screen.findByRole('heading', { level: 1, name: 'Maya Chen' });
    expect(name.parentElement).toHaveTextContent('Customer');
    expect(screen.getByRole('link', { name: 'Contacts' })).toHaveAttribute('href', '/contacts');
    const details = region('Details');
    expect(within(details).getByRole('link', { name: 'Brightwater Clinics' })).toHaveAttribute(
      'href',
      '/organizations/1',
    );
    expect(within(details).getByRole('link', { name: 'maya@brightwater.example' })).toHaveAttribute(
      'href',
      'mailto:maya@brightwater.example',
    );
    for (const text of ['Head of Operations', '+1 555 0100', 'Customer']) expect(details).toHaveTextContent(text);
    expect(within(details).getByText('Added').nextSibling).toHaveTextContent('Robin Voss · Nov 1, 2026');
    expect(within(details).getByText('Last changed').nextSibling).toHaveTextContent('Tess Marsh · Nov 1, 2026');
  });

  it('lists the deals where they are the main contact', async () => {
    fakeApi(mayaApi);
    openAt('/contacts/5');

    await screen.findByRole('heading', { level: 1, name: 'Maya Chen' });
    const deals = region('Deals');
    expect(deals).toHaveTextContent('1 deal as main contact');
    expect(within(deals).getByRole('link', { name: 'Brightwater annual subscription' })).toHaveAttribute(
      'href',
      '/deals/3',
    );
    expect(deals).toHaveTextContent('Late');
  });

  it('shows their timeline, without naming them on the entries logged on them', async () => {
    fakeApi(mayaApi);
    openAt('/contacts/5');

    const timeline = await screen.findByRole('region', { name: 'Timeline' });
    expect(await within(timeline).findByText('Called about the renewal')).toBeInTheDocument();
    expect(within(timeline).queryByRole('link', { name: 'with Maya Chen' })).not.toBeInTheDocument();
  });

  it('says "No organization", None and "No deals yet" for what a contact is missing', async () => {
    fakeApi({ 'GET /api/contacts/6': tomDetail, 'GET /api/contacts/6/timeline': noTimeline });
    openAt('/contacts/6');

    await screen.findByRole('heading', { level: 1, name: 'Tom Reyes' });
    const details = region('Details');
    expect(details).toHaveTextContent('No organization');
    expect(within(details).getAllByText('None')).toHaveLength(3);
    expect(details).toHaveTextContent('Lead');
    expect(region('Deals')).toHaveTextContent('0 deals as main contact');
    expect(region('Deals')).toHaveTextContent('No deals yet.');
  });
});

describe('logging and editing from the page (RP2)', () => {
  it('Log activity opens the activity form, and Cancel closes it', async () => {
    const user = userEvent.setup({ delay: null });
    fakeApi(mayaApi);
    openAt('/contacts/5');

    await user.click(await screen.findByRole('button', { name: 'Log activity' }));
    const dialog = await screen.findByRole('dialog', { name: 'Log activity' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it("Edit opens the contact's form with their details", async () => {
    const user = userEvent.setup({ delay: null });
    fakeApi(mayaApi);
    openAt('/contacts/5');

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit contact' });
    expect(within(dialog).getByLabelText(/^Name/)).toHaveValue('Maya Chen');
    expect(within(dialog).getByLabelText(/^Organization/)).toHaveTextContent('Brightwater Clinics');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('deleting from the page (DE1, DE3)', () => {
  it('asks first, then deletes them and goes back to the Contacts table', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({
      ...mayaApi,
      'GET /api/contacts/5/delete-impact': { deals: 1, activities: 3 },
      'DELETE /api/contacts/5': undefined,
      'GET /api/contacts': contactPage([tom], 1, { all: 1, lead: 1, qualified: 0, customer: 0 }),
    });
    const { router } = openAt('/contacts/5');

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Delete Maya Chen?');
    expect(dialog).toHaveTextContent('The 1 deal with Maya Chen as main contact will be kept, with no main contact.');
    expect(dialog).toHaveTextContent('The 3 activities logged on Maya Chen will be deleted.');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('heading', { level: 1, name: /^Contacts/ })).toHaveTextContent('Contacts · 1');
    expect(router.state.location.pathname).toBe('/contacts');
    await waitFor(() => expect(asked(requests)).toContain('DELETE /api/contacts/5'));
    expect(asked(requests).filter((r) => r === 'GET /api/contacts/5')).toHaveLength(1);
  });
});

describe('a contact that is not there (SH4)', () => {
  it('says the contact no longer exists, with a link back to Contacts', async () => {
    fakeApi({ 'GET /api/contacts/9': reply(404, { detail: 'Contact not found' }) });
    openAt('/contacts/9');

    expect(await screen.findByRole('heading', { name: 'This contact no longer exists' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Contacts' })).toHaveAttribute('href', '/contacts');
  });

  it("says when the contact couldn't be loaded", async () => {
    fakeApi({ 'GET /api/contacts/5': reply(500, { detail: 'The database is locked' }) });
    openAt('/contacts/5');
    expect(await screen.findByRole('heading', { name: "Couldn't load the contact" })).toBeInTheDocument();
  });
});
