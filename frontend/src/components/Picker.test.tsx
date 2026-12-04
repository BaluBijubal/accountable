import { useState } from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { Option, Ref } from '../api/types';
import { fakeApi, reply } from '../test/fakeApi';
import { renderWithApp } from '../test/render';
import { Messages } from './Messages';
import { ContactPicker, OrganizationPicker, Picker } from './Picker';

const organizations: Option[] = [
  { id: 1, name: 'Brightwater Clinics' },
  { id: 2, name: 'Halden Freight' },
];

/** An Organization field as a form has it: a label, and the picker showing what was chosen. */
function OrganizationField({ start = null }: { start?: Ref | null }) {
  const [value, setValue] = useState<Ref | null>(start);
  return (
    <>
      <label htmlFor="organization">Organization</label>
      <OrganizationPicker
        id="organization"
        value={value}
        onChange={setValue}
        placeholder="No organization"
        clearLabel="No organization"
      />
      <Messages />
    </>
  );
}

function ContactField({ organizationId }: { organizationId: number | null }) {
  const [value, setValue] = useState<Ref | null>(null);
  return (
    <>
      <label htmlFor="contact">Main contact</label>
      <ContactPicker
        id="contact"
        organizationId={organizationId}
        value={value}
        onChange={setValue}
        placeholder="No main contact"
      />
      <Messages />
    </>
  );
}

const field = (label: string) => screen.getByRole('combobox', { name: label });
const search = (noun: string) => screen.getByPlaceholderText(`Search ${noun}s`);

describe('the organization picker (FM7)', () => {
  it('puts focus in its search box as it opens', async () => {
    const user = userEvent.setup({ delay: null });
    fakeApi({ 'GET /api/organizations/options': organizations });
    renderWithApp(<OrganizationField />);
    await user.click(field('Organization'));
    expect(search('organization')).toHaveFocus();
  });

  it('searches as you type, and shows the one chosen', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({
      'GET /api/organizations/options': organizations,
      'GET /api/organizations/options?q=hal': [organizations[1]],
    });
    renderWithApp(<OrganizationField />);
    expect(field('Organization')).toHaveTextContent('No organization');

    await user.click(field('Organization'));
    expect(await screen.findByRole('option', { name: 'Brightwater Clinics' })).toBeInTheDocument();
    await user.type(search('organization'), 'hal');
    await waitFor(() => expect(screen.queryByRole('option', { name: 'Brightwater Clinics' })).not.toBeInTheDocument());
    await user.click(screen.getByRole('option', { name: 'Halden Freight' }));

    expect(field('Organization')).toHaveTextContent('Halden Freight');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(requests.map((r) => r.path)).toContain('/api/organizations/options?q=hal');
  });

  it('can be used with the keyboard alone (QA2)', async () => {
    const user = userEvent.setup({ delay: null });
    fakeApi({ 'GET /api/organizations/options': organizations });
    renderWithApp(<OrganizationField />);
    await user.tab();
    expect(field('Organization')).toHaveFocus();
    await user.keyboard('{Enter}');
    await screen.findByRole('option', { name: 'Brightwater Clinics' });
    await user.keyboard('{ArrowDown}{Enter}');
    expect(field('Organization')).toHaveTextContent('Halden Freight');
  });

  it('starts afresh each time it opens', async () => {
    const user = userEvent.setup({ delay: null });
    fakeApi({ 'GET /api/organizations/options': organizations });
    renderWithApp(<OrganizationField />);
    await user.click(field('Organization'));
    await user.type(search('organization'), 'Brightwater');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    await user.click(field('Organization'));
    expect(search('organization')).toHaveValue('');
  });

  it('says when there are none yet', async () => {
    const user = userEvent.setup({ delay: null });
    fakeApi({ 'GET /api/organizations/options': [] });
    renderWithApp(<OrganizationField />);
    await user.click(field('Organization'));
    expect(await screen.findByText('No organizations yet')).toBeInTheDocument();
  });

  it('offers to clear the choice', async () => {
    const user = userEvent.setup({ delay: null });
    fakeApi({ 'GET /api/organizations/options': organizations });
    renderWithApp(<OrganizationField start={organizations[0]} />);
    expect(field('Organization')).toHaveTextContent('Brightwater Clinics');
    await user.click(field('Organization'));
    await user.click(await screen.findByRole('option', { name: 'No organization' }));
    expect(field('Organization')).toHaveTextContent('No organization');
  });

  it('adds an organization with just the name typed, and chooses it', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({
      'GET /api/organizations/options': [],
      'POST /api/organizations': (req: { body: { name: string } }) => ({ id: 9, name: req.body.name }),
    });
    renderWithApp(<OrganizationField />);
    await user.click(field('Organization'));
    await user.type(search('organization'), 'Northwind');
    await user.click(await screen.findByRole('option', { name: 'Add "Northwind"' }));

    await waitFor(() => expect(field('Organization')).toHaveTextContent('Northwind'));
    expect(requests.find((r) => r.method === 'POST')?.body).toEqual({ name: 'Northwind' });
  });

  it("doesn't offer to add a name it already has, whatever its capitals", async () => {
    const user = userEvent.setup({ delay: null });
    fakeApi({
      'GET /api/organizations/options': organizations,
      'GET /api/organizations/options?q=halden+freight': [organizations[1]],
    });
    renderWithApp(<OrganizationField />);
    await user.click(field('Organization'));
    await user.type(search('organization'), 'halden freight');
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1));
    expect(screen.getByRole('option', { name: 'Halden Freight' })).toBeInTheDocument();
  });
});

describe('the main contact picker (FM4, FM7)', () => {
  it('waits for an organization', () => {
    renderWithApp(<ContactField organizationId={null} />);
    expect(field('Main contact')).toBeDisabled();
  });

  it("offers the organization's contacts", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({ 'GET /api/contacts/options': [{ id: 5, name: 'Maya Chen' }] });
    renderWithApp(<ContactField organizationId={1} />);
    await user.click(field('Main contact'));
    await user.click(await screen.findByRole('option', { name: 'Maya Chen' }));
    expect(field('Main contact')).toHaveTextContent('Maya Chen');
    expect(requests[0].path).toBe('/api/contacts/options?organization_id=1');
  });

  it('adds a contact at the organization', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({
      'GET /api/contacts/options': [],
      'POST /api/contacts': { id: 12, name: 'Ade Okafor', organization_id: 1 },
    });
    renderWithApp(<ContactField organizationId={1} />);
    await user.click(field('Main contact'));
    await user.type(search('contact'), 'Ade Okafor');
    await user.click(await screen.findByRole('option', { name: 'Add "Ade Okafor"' }));

    await waitFor(() => expect(field('Main contact')).toHaveTextContent('Ade Okafor'));
    expect(requests.find((r) => r.method === 'POST')?.body).toEqual({ name: 'Ade Okafor', organization_id: 1 });
  });

  it("says when it couldn't add the contact, and keeps the search", async () => {
    const user = userEvent.setup({ delay: null });
    fakeApi({
      'GET /api/contacts/options': [],
      'POST /api/contacts': reply(500, { detail: 'Something broke' }),
    });
    renderWithApp(<ContactField organizationId={1} />);
    await user.click(field('Main contact'));
    await user.type(search('contact'), 'Ade Okafor');
    await user.click(await screen.findByRole('option', { name: 'Add "Ade Okafor"' }));

    expect(
      await screen.findByText("Couldn't add the contact. Check that Accountable is still running, then try again."),
    ).toBeInTheDocument();
    expect(field('Main contact')).toHaveTextContent('No main contact');
    expect(search('contact')).toHaveValue('Ade Okafor');
    expect(screen.getByRole('option', { name: 'Add "Ade Okafor"' })).toHaveAttribute('aria-disabled', 'false');
  });
});

describe('a picker that only chooses', () => {
  function OnlyChooses({ options }: { options: Option[] }) {
    const [query, setQuery] = useState('');
    return (
      <>
        <label htmlFor="pick">Organization</label>
        <Picker
          id="pick"
          value={null}
          onChange={() => {}}
          placeholder="No organization"
          noun="organization"
          options={options}
          loading={false}
          query={query}
          onQueryChange={setQuery}
        />
      </>
    );
  }

  it('says when nothing matches, and offers no Add', async () => {
    const user = userEvent.setup({ delay: null });
    renderWithApp(<OnlyChooses options={[]} />);
    await user.click(field('Organization'));
    expect(screen.getByText('No organizations yet')).toBeInTheDocument();
    await user.type(search('organization'), 'Northwind');
    expect(screen.getByText('No organizations match')).toBeInTheDocument();
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
  });
});
