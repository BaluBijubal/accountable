import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Deal } from '../api/types';
import { todayISO } from '../lib/format';
import { fakeApi, reply, type FakeRequest } from '../test/fakeApi';
import { renderWithApp } from '../test/render';
import { DealForm } from './DealForm';

function open() {
  renderWithApp(<DealForm open onOpenChange={vi.fn()} />);
  return {
    stage: screen.getByLabelText('Stage') as HTMLSelectElement,
    probability: screen.getByLabelText('Probability') as HTMLInputElement,
    closeDate: screen.getByLabelText('Close date') as HTMLInputElement,
  };
}

describe('the deal form (FM6)', () => {
  it('starts at New with its usual probability', () => {
    const { stage, probability, closeDate } = open();
    expect(stage.value).toBe('new');
    expect(probability.value).toBe('10');
    expect(closeDate.value).toBe('');
  });

  it('sets the probability when the stage changes', async () => {
    const user = userEvent.setup({ delay: null });
    const { stage, probability, closeDate } = open();
    await user.selectOptions(stage, 'proposal');
    expect(probability.value).toBe('50');
    await user.selectOptions(stage, 'negotiation');
    expect(probability.value).toBe('75');
    expect(closeDate.value).toBe('');
  });

  it('fills in today for Won and Lost', async () => {
    const user = userEvent.setup({ delay: null });
    const { stage, probability, closeDate } = open();
    await user.selectOptions(stage, 'won');
    expect(probability.value).toBe('100');
    expect(closeDate.value).toBe(todayISO());
    await user.selectOptions(stage, 'lost');
    expect(probability.value).toBe('0');
    expect(closeDate.value).toBe(todayISO());
  });

  it('lets both be changed again before saving', async () => {
    const user = userEvent.setup({ delay: null });
    const { stage, probability, closeDate } = open();
    await user.selectOptions(stage, 'won');
    await user.clear(probability);
    await user.type(probability, '90');
    await user.clear(closeDate);
    await user.type(closeDate, '2026-11-20');
    expect(probability.value).toBe('90');
    expect(closeDate.value).toBe('2026-11-20');
  });

  it('says what a new deal needs', async () => {
    const user = userEvent.setup({ delay: null });
    open();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Enter a name')).toBeInTheDocument();
    expect(screen.getAllByRole('alert').map((a) => a.textContent)).toEqual([
      'Enter a name',
      'Choose an organization',
      'Enter a value',
    ]);
    expect(screen.getByLabelText(/^Name/)).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('changing the organization (FM4)', () => {
  const deal: Deal = {
    id: 3,
    name: 'Brightwater annual subscription',
    organization_id: 1,
    organization: { id: 1, name: 'Brightwater Clinics' },
    contact_id: 5,
    contact: { id: 5, name: 'Maya Chen' },
    stage: 'proposal',
    value: 18_500,
    probability: 50,
    close_date: null,
    position: 1,
    expected: 9_250,
    is_late: false,
    created_at: '2026-11-01T10:00:00',
    updated_at: '2026-11-01T10:00:00',
  };

  /** The API, as far as the form asks it: the organizations to choose from, and Maya, now at `mayaAt`. */
  function serve(mayaAt: number) {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const body = url.startsWith('/api/organizations/options')
          ? [
              { id: 1, name: 'Brightwater Clinics' },
              { id: 2, name: 'Halden Freight' },
            ]
          : url === '/api/contacts/5'
            ? { id: 5, name: 'Maya Chen', organization_id: mayaAt, status: 'customer', deals: [] }
            : null;
        return new Response(JSON.stringify(body), { status: body ? 200 : 404 });
      }),
    );
  }

  afterEach(() => vi.unstubAllGlobals());

  async function chooseHalden() {
    const user = userEvent.setup({ delay: null });
    renderWithApp(<DealForm open onOpenChange={vi.fn()} deal={deal} />);
    expect(screen.getByLabelText('Main contact')).toHaveTextContent('Maya Chen');
    await user.click(screen.getByLabelText(/^Organization/));
    await user.click(await screen.findByRole('option', { name: 'Halden Freight' }));
    expect(screen.getByLabelText(/^Organization/)).toHaveTextContent('Halden Freight');
  }

  it("clears the main contact when they aren't at the new organization", async () => {
    serve(1);
    await chooseHalden();
    expect(screen.getByLabelText('Main contact')).toHaveTextContent('No main contact');
    await waitFor(() => expect(fetch).toHaveBeenCalledWith('/api/contacts/5', expect.anything()));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByLabelText('Main contact')).toHaveTextContent('No main contact');
  });

  it('keeps a main contact who has moved to the new organization', async () => {
    serve(2);
    await chooseHalden();
    await waitFor(() => expect(screen.getByLabelText('Main contact')).toHaveTextContent('Maya Chen'));
  });
});

describe('saving a deal (FM4, FM5)', () => {
  const brightwater = { id: 1, name: 'Brightwater Clinics' };
  const halden = { id: 2, name: 'Halden Freight' };
  const maya = { id: 5, name: 'Maya Chen' };
  const deal: Deal = {
    id: 3,
    name: 'Brightwater annual subscription',
    organization_id: 1,
    organization: brightwater,
    contact_id: 5,
    contact: maya,
    stage: 'proposal',
    value: 18_500,
    probability: 50,
    close_date: null,
    position: 1,
    expected: 9_250,
    is_late: false,
    created_at: '2026-11-01T10:00:00',
    updated_at: '2026-11-01T10:00:00',
  };

  const saved = (requests: FakeRequest[], method: string) =>
    waitFor(() => {
      const request = requests.find((r) => r.method === method);
      expect(request).toBeDefined();
      return request!;
    });

  const organizationField = () => screen.getByLabelText(/^Organization/);
  const contactField = () => screen.getByLabelText('Main contact');

  async function choose(field: HTMLElement, option: string) {
    const user = userEvent.setup({ delay: null });
    await user.click(field);
    await user.click(await screen.findByRole('option', { name: option }));
  }

  it('adds a deal with what was typed', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({
      'GET /api/organizations/options': [brightwater, halden],
      'GET /api/contacts/options': [maya],
      'POST /api/deals': { ...deal, id: 9 },
    });
    const onOpenChange = vi.fn();
    renderWithApp(<DealForm open onOpenChange={onOpenChange} />);
    expect(screen.getByRole('dialog', { name: 'Add deal' })).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^Name/), 'Brightwater pilot');
    await choose(organizationField(), 'Brightwater Clinics');
    await choose(contactField(), 'Maya Chen');
    await user.type(screen.getByLabelText(/^Value/), '$12,500');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    const post = await saved(requests, 'POST');
    expect(post.path).toBe('/api/deals');
    expect(post.body).toEqual({
      name: 'Brightwater pilot',
      organization_id: 1,
      contact_id: 5,
      stage: 'new',
      value: 12_500,
      probability: 10,
      close_date: null,
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('waits for an organization before a main contact can be chosen', async () => {
    fakeApi({ 'GET /api/organizations/options': [brightwater] });
    renderWithApp(<DealForm open onOpenChange={vi.fn()} />);
    expect(contactField()).toBeDisabled();
    expect(screen.getByText('Choose an organization first.')).toBeInTheDocument();

    await choose(organizationField(), 'Brightwater Clinics');
    expect(contactField()).toBeEnabled();
    expect(screen.queryByText('Choose an organization first.')).not.toBeInTheDocument();
  });

  it('marks a missing organization beside its field', async () => {
    const user = userEvent.setup({ delay: null });
    renderWithApp(<DealForm open onOpenChange={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(organizationField()).toHaveAttribute('aria-invalid', 'true'));
    expect(organizationField()).toHaveAccessibleDescription('Choose an organization');
  });

  it("starts in the column it's added in, with the organization whose page it's on", () => {
    renderWithApp(<DealForm open onOpenChange={vi.fn()} stage="won" organization={brightwater} />);
    expect(screen.getByLabelText('Stage')).toHaveValue('won');
    expect(screen.getByLabelText('Probability')).toHaveValue('100');
    expect(screen.getByLabelText('Close date')).toHaveValue(todayISO());
    expect(organizationField()).toHaveTextContent('Brightwater Clinics');
    expect(contactField()).toHaveTextContent('No main contact');
  });

  it('saves an edited deal', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({ 'PATCH /api/deals/3': { ...deal, value: 20_000 } });
    renderWithApp(<DealForm open onOpenChange={vi.fn()} deal={deal} />);
    expect(screen.getByRole('dialog', { name: 'Edit deal' })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Value/)).toHaveValue('18,500');

    await user.clear(screen.getByLabelText(/^Value/));
    await user.type(screen.getByLabelText(/^Value/), '20000');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    const patch = await saved(requests, 'PATCH');
    expect(patch.path).toBe('/api/deals/3');
    expect(patch.body).toEqual({
      name: 'Brightwater annual subscription',
      organization_id: 1,
      contact_id: 5,
      stage: 'proposal',
      value: 20_000,
      probability: 50,
      close_date: null,
    });
  });

  it('saves a deal that has lost its organization without one', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({ 'PATCH /api/deals/3': deal });
    const orphan: Deal = { ...deal, organization_id: null, organization: null, contact_id: null, contact: null };
    renderWithApp(<DealForm open onOpenChange={vi.fn()} deal={orphan} />);
    expect(screen.getByLabelText('Organization')).toHaveTextContent('No organization');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    const patch = await saved(requests, 'PATCH');
    expect(patch.body).toMatchObject({ organization_id: null, contact_id: null });
  });

  it('keeps the main contact when the same organization is chosen again', async () => {
    fakeApi({ 'GET /api/organizations/options': [brightwater, halden] });
    renderWithApp(<DealForm open onOpenChange={vi.fn()} deal={deal} />);
    await choose(organizationField(), 'Brightwater Clinics');
    expect(contactField()).toHaveTextContent('Maya Chen');
  });

  it('leaves the main contact cleared when they no longer exist', async () => {
    const requests = fakeApi({
      'GET /api/organizations/options': [brightwater, halden],
      'GET /api/contacts/5': reply(404, { detail: 'Contact not found' }),
    });
    renderWithApp(<DealForm open onOpenChange={vi.fn()} deal={deal} />);
    await choose(organizationField(), 'Halden Freight');
    await waitFor(() => expect(requests.map((r) => r.path)).toContain('/api/contacts/5'));
    await new Promise((r) => setTimeout(r, 20));
    expect(contactField()).toHaveTextContent('No main contact');
  });

  it("checks a won deal's close date again when the stage changes after a failed save (FM6)", async () => {
    const user = userEvent.setup({ delay: null });
    renderWithApp(<DealForm open onOpenChange={vi.fn()} stage="won" />);
    await user.clear(screen.getByLabelText('Close date'));
    await user.type(screen.getByLabelText('Close date'), '2099-01-01');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText("A won or lost deal can't close after today")).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Stage'), 'lost');
    expect(screen.getByLabelText('Close date')).toHaveValue(todayISO());
    await waitFor(() =>
      expect(screen.queryByText("A won or lost deal can't close after today")).not.toBeInTheDocument(),
    );
  });
});
