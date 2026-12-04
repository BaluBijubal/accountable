import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Organization } from '../api/types';
import { fakeApi, type FakeRequest } from '../test/fakeApi';
import { renderWithApp } from '../test/render';
import { OrganizationForm } from './OrganizationForm';

const industries = ['Healthcare', 'Logistics'];

const halden: Organization = {
  id: 4,
  name: 'Halden Freight',
  website: null,
  industry: 'Logistics',
  notes: 'Ships from Rotterdam',
  created_at: '2026-11-01T10:00:00',
  updated_at: '2026-11-01T10:00:00',
};

const saved = (requests: FakeRequest[], method: string) =>
  waitFor(() => {
    const request = requests.find((r) => r.method === method);
    expect(request).toBeDefined();
    return request!;
  });

describe('the organization form (FM1, FM2)', () => {
  it('adds an organization with what was typed', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({
      'GET /api/organizations/industries': industries,
      'POST /api/organizations': { ...halden, id: 9, name: 'Northwind Health' },
    });
    const onOpenChange = vi.fn();
    renderWithApp(<OrganizationForm open onOpenChange={onOpenChange} />);
    expect(screen.getByRole('dialog', { name: 'Add organization' })).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^Name/), 'Northwind Health');
    await user.type(screen.getByLabelText('Website'), 'northwind.example');
    await user.type(screen.getByLabelText('Industry'), 'Healthcare');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    const post = await saved(requests, 'POST');
    expect(post.path).toBe('/api/organizations');
    expect(post.body).toEqual({
      name: 'Northwind Health',
      website: 'northwind.example',
      industry: 'Healthcare',
      notes: null,
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('needs a name', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({ 'GET /api/organizations/industries': industries });
    const onOpenChange = vi.fn();
    renderWithApp(<OrganizationForm open onOpenChange={onOpenChange} />);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a name');
    expect(screen.getByLabelText(/^Name/)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/^Name/)).toHaveAccessibleDescription('Enter a name');
    expect(requests.filter((r) => r.method === 'POST')).toEqual([]);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('suggests the industries already in use', async () => {
    fakeApi({ 'GET /api/organizations/industries': industries });
    renderWithApp(<OrganizationForm open onOpenChange={vi.fn()} />);
    const industry = screen.getByLabelText('Industry') as HTMLInputElement;
    await waitFor(() => expect([...industry.list!.options].map((o) => o.value)).toEqual(industries));
  });

  it('edits an organization, starting with what it has', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({
      'GET /api/organizations/industries': industries,
      'PATCH /api/organizations/4': { ...halden, name: 'Halden Freight Group' },
    });
    renderWithApp(<OrganizationForm open onOpenChange={vi.fn()} organization={halden} />);
    expect(screen.getByRole('dialog', { name: 'Edit organization' })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Name/)).toHaveValue('Halden Freight');
    expect(screen.getByLabelText('Website')).toHaveValue('');
    expect(screen.getByLabelText('Industry')).toHaveValue('Logistics');
    expect(screen.getByLabelText('Notes')).toHaveValue('Ships from Rotterdam');

    await user.type(screen.getByLabelText(/^Name/), ' Group');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    const patch = await saved(requests, 'PATCH');
    expect(patch.path).toBe('/api/organizations/4');
    expect(patch.body).toEqual({
      name: 'Halden Freight Group',
      website: null,
      industry: 'Logistics',
      notes: 'Ships from Rotterdam',
    });
  });

  it("shows the details an organization doesn't have as empty fields", () => {
    fakeApi({ 'GET /api/organizations/industries': industries });
    renderWithApp(
      <OrganizationForm open onOpenChange={vi.fn()} organization={{ ...halden, industry: null, notes: null }} />,
    );
    expect(screen.getByLabelText('Industry')).toHaveValue('');
    expect(screen.getByLabelText('Notes')).toHaveValue('');
  });
});
