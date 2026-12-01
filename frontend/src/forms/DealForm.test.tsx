import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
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
