import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Contact } from '../api/types';
import { fakeApi, type FakeRequest } from '../test/fakeApi';
import { renderWithApp } from '../test/render';
import { ContactForm } from './ContactForm';

const maya: Contact = {
  id: 5,
  name: 'Maya Chen',
  email: 'maya@brightwater.example',
  phone: null,
  job_title: 'Practice manager',
  organization_id: 1,
  organization: { id: 1, name: 'Brightwater Clinics' },
  status: 'qualified',
  created_at: '2026-11-01T10:00:00',
  updated_at: '2026-11-01T10:00:00',
};

const organizations = [
  { id: 1, name: 'Brightwater Clinics' },
  { id: 2, name: 'Halden Freight' },
];

const saved = (requests: FakeRequest[], method: string) =>
  waitFor(() => {
    const request = requests.find((r) => r.method === method);
    expect(request).toBeDefined();
    return request!;
  });

describe('the contact form (FM1, FM3)', () => {
  it('adds a contact, as a Lead to start with', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({ 'POST /api/contacts': { ...maya, id: 12, name: 'Ade Okafor' } });
    const onOpenChange = vi.fn();
    renderWithApp(<ContactForm open onOpenChange={onOpenChange} />);
    expect(screen.getByRole('dialog', { name: 'Add contact' })).toBeInTheDocument();
    expect(screen.getByLabelText('Status')).toHaveValue('lead');
    expect(screen.getByLabelText('Organization')).toHaveTextContent('No organization');

    await user.type(screen.getByLabelText(/^Name/), 'Ade Okafor');
    await user.type(screen.getByLabelText('Phone'), '555-0100');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    const post = await saved(requests, 'POST');
    expect(post.path).toBe('/api/contacts');
    expect(post.body).toEqual({
      name: 'Ade Okafor',
      email: null,
      phone: '555-0100',
      job_title: null,
      organization_id: null,
      status: 'lead',
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("starts with the organization whose page it's added on", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({ 'POST /api/contacts': { ...maya, id: 12, name: 'Ade Okafor' } });
    renderWithApp(<ContactForm open onOpenChange={vi.fn()} organization={{ id: 2, name: 'Halden Freight' }} />);
    expect(screen.getByLabelText('Organization')).toHaveTextContent('Halden Freight');

    await user.type(screen.getByLabelText(/^Name/), 'Ade Okafor');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    const post = await saved(requests, 'POST');
    expect(post.body).toMatchObject({ name: 'Ade Okafor', organization_id: 2 });
  });

  it('checks that an email looks like one', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({});
    renderWithApp(<ContactForm open onOpenChange={vi.fn()} />);
    await user.type(screen.getByLabelText(/^Name/), 'Ade Okafor');
    await user.type(screen.getByLabelText('Email'), 'ade@');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Enter an email address like name@example.com');
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(requests).toEqual([]);
  });

  it('edits a contact, starting with what they have', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({
      'GET /api/organizations/options': organizations,
      'PATCH /api/contacts/5': { ...maya, organization_id: 2, status: 'customer' },
    });
    renderWithApp(<ContactForm open onOpenChange={vi.fn()} contact={maya} />);
    expect(screen.getByRole('dialog', { name: 'Edit contact' })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Name/)).toHaveValue('Maya Chen');
    expect(screen.getByLabelText('Email')).toHaveValue('maya@brightwater.example');
    expect(screen.getByLabelText('Phone')).toHaveValue('');
    expect(screen.getByLabelText('Job title')).toHaveValue('Practice manager');
    expect(screen.getByLabelText('Organization')).toHaveTextContent('Brightwater Clinics');

    await user.click(screen.getByLabelText('Organization'));
    await user.click(await screen.findByRole('option', { name: 'Halden Freight' }));
    await user.selectOptions(screen.getByLabelText('Status'), 'customer');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    const patch = await saved(requests, 'PATCH');
    expect(patch.path).toBe('/api/contacts/5');
    expect(patch.body).toEqual({
      name: 'Maya Chen',
      email: 'maya@brightwater.example',
      phone: null,
      job_title: 'Practice manager',
      organization_id: 2,
      status: 'customer',
    });
  });

  it('can take a contact out of their organization', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({
      'GET /api/organizations/options': organizations,
      'PATCH /api/contacts/5': { ...maya, organization_id: null, organization: null },
    });
    renderWithApp(<ContactForm open onOpenChange={vi.fn()} contact={maya} />);
    await user.click(screen.getByLabelText('Organization'));
    await user.click(await screen.findByRole('option', { name: 'No organization' }));
    expect(screen.getByLabelText('Organization')).toHaveTextContent('No organization');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    const patch = await saved(requests, 'PATCH');
    expect(patch.body).toMatchObject({ organization_id: null });
  });
});
