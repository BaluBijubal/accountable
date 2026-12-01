import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Deal } from '../api/types';
import { todayISO } from '../lib/format';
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
    const user = userEvent.setup();
    const { stage, probability, closeDate } = open();
    await user.selectOptions(stage, 'proposal');
    expect(probability.value).toBe('50');
    await user.selectOptions(stage, 'negotiation');
    expect(probability.value).toBe('75');
    expect(closeDate.value).toBe('');
  });

  it('fills in today for Won and Lost', async () => {
    const user = userEvent.setup();
    const { stage, probability, closeDate } = open();
    await user.selectOptions(stage, 'won');
    expect(probability.value).toBe('100');
    expect(closeDate.value).toBe(todayISO());
    await user.selectOptions(stage, 'lost');
    expect(probability.value).toBe('0');
    expect(closeDate.value).toBe(todayISO());
  });

  it('lets both be changed again before saving', async () => {
    const user = userEvent.setup();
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
    const user = userEvent.setup();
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
    const user = userEvent.setup();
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
