import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { StatusFilter } from './StatusFilter';

const counts = { all: 1240, lead: 610, qualified: 380, customer: 250 };

describe('StatusFilter (TB6)', () => {
  it('offers All, Lead, Qualified and Customer, each with its count', () => {
    render(<StatusFilter value="" counts={counts} onChange={vi.fn()} />);
    const options = screen.getAllByRole('radio').map((option) => option.textContent);
    expect(options).toEqual(['All1,240', 'Lead610', 'Qualified380', 'Customer250']);
    expect(screen.getByRole('radiogroup', { name: 'Status' })).toBeInTheDocument();
  });

  it('marks the chosen status', () => {
    render(<StatusFilter value="qualified" counts={counts} onChange={vi.fn()} />);
    expect(screen.getByRole('radio', { name: /Qualified/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /All/ })).not.toBeChecked();
  });

  it('chooses a status, or All, when pressed', async () => {
    const user = userEvent.setup({ delay: null });
    const onChange = vi.fn();
    render(<StatusFilter value="lead" counts={counts} onChange={onChange} />);
    await user.click(screen.getByRole('radio', { name: /Customer/ }));
    await user.click(screen.getByRole('radio', { name: /All/ }));
    expect(onChange.mock.calls).toEqual([['customer'], ['']]);
  });

  it('shows the options without counts until they arrive', () => {
    render(<StatusFilter value="" counts={undefined} onChange={vi.fn()} />);
    const options = screen.getAllByRole('radio').map((option) => option.textContent);
    expect(options).toEqual(['All', 'Lead', 'Qualified', 'Customer']);
  });
});
