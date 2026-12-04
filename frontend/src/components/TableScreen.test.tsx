import type { ComponentProps } from 'react';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithApp } from '../test/render';
import { TableScreen } from './TableScreen';

type Props = ComponentProps<typeof TableScreen>;

function renderScreen(overrides: Partial<Props> = {}) {
  const props: Props = {
    title: 'Deals',
    noun: 'deals',
    total: 2340,
    page: 2,
    pageSize: 25,
    onPage: vi.fn(),
    q: '',
    onSearch: vi.fn(),
    searchLabel: 'Search deals',
    addLabel: 'Add deal',
    onAdd: vi.fn(),
    loading: false,
    children: <p>The deals table</p>,
    ...overrides,
  };
  renderWithApp(<TableScreen {...props} />);
  return props;
}

describe('TableScreen (TB1 to TB8)', () => {
  it('shows the title with the count, search, the filter, Add, the table and the pager', () => {
    renderScreen({ filter: <p>The status filter</p> });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Deals · 2,340');
    expect(screen.getByRole('searchbox', { name: 'Search deals' })).toHaveAttribute('placeholder', 'Search deals');
    expect(screen.getByText('The status filter')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add deal' })).toBeInTheDocument();
    expect(screen.getByText('The deals table')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Pages' })).toHaveTextContent('26–50 of 2,340');
  });

  it('opens the form from Add, and pages with the pager', async () => {
    const user = userEvent.setup({ delay: null });
    const props = renderScreen();
    await user.click(screen.getByRole('button', { name: 'Add deal' }));
    expect(props.onAdd).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(props.onPage).toHaveBeenCalledWith(3);
  });

  it('shows the table with no count or pager while the first page loads', () => {
    renderScreen({ total: undefined, loading: true });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Deals$/);
    expect(screen.getByText('The deals table')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Pages' })).not.toBeInTheDocument();
  });

  it('says "No deals yet" with the Add button when there are none (TB8)', async () => {
    const user = userEvent.setup({ delay: null });
    const props = renderScreen({ total: 0 });
    expect(screen.getByRole('heading', { name: 'No deals yet' })).toBeInTheDocument();
    expect(screen.queryByText('The deals table')).not.toBeInTheDocument();
    const addButtons = screen.getAllByRole('button', { name: 'Add deal' });
    expect(addButtons).toHaveLength(2);
    await user.click(addButtons[1]);
    expect(props.onAdd).toHaveBeenCalledTimes(1);
  });

  it('can name the empty state for the chosen filter', () => {
    renderScreen({ total: 0, emptyTitle: 'No customers yet' });
    expect(screen.getByRole('heading', { name: 'No customers yet' })).toBeInTheDocument();
  });

  it('says "No deals match" the search, and offers Clear search (TB8)', async () => {
    const user = userEvent.setup({ delay: null });
    const props = renderScreen({ total: 0, q: 'acme' });
    expect(screen.getByRole('heading', { name: 'No deals match "acme"' })).toBeInTheDocument();
    expect(screen.getByText('Try a shorter search, or check the spelling.')).toBeInTheDocument();
    expect(screen.queryByText('The deals table')).not.toBeInTheDocument();
    // The search box has its own Clear search icon; this is the empty state's button, with words.
    await user.click(screen.getByText('Clear search'));
    expect(props.onSearch).toHaveBeenCalledWith('');
  });

  it("doesn't say there are none while the page is still loading", () => {
    renderScreen({ total: 0, loading: true });
    expect(screen.queryByRole('heading', { name: 'No deals yet' })).not.toBeInTheDocument();
    expect(screen.getByText('The deals table')).toBeInTheDocument();
  });

  it("says the deals couldn't load, and what to do", () => {
    renderScreen({ total: undefined, error: true });
    expect(screen.getByRole('heading', { name: "Couldn't load the deals" })).toBeInTheDocument();
    expect(screen.getByText('Check that Accountable is still running, then refresh the page.')).toBeInTheDocument();
    expect(screen.queryByText('The deals table')).not.toBeInTheDocument();
  });
});
