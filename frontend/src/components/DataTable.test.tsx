import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { money } from '../lib/format';
import { DataTable, type Column } from './DataTable';

type Deal = { id: number; name: string; value: number; stage: string };

const columns: Column<Deal>[] = [
  { id: 'name', header: 'Name', cell: (deal) => deal.name, width: '40%' },
  { id: 'value', header: 'Value', cell: (deal) => money(deal.value), numeric: true },
  { id: 'stage', header: 'Stage', cell: (deal) => deal.stage, sortable: false },
];

const rows: Deal[] = [
  { id: 1, name: 'Brightwater annual subscription', value: 12500, stage: 'Proposal' },
  { id: 2, name: 'Northwind pilot', value: 4000, stage: 'New' },
];

function renderTable(props: {
  sort?: string;
  dir?: 'asc' | 'desc';
  withActions?: boolean;
  pending?: (deal: Deal) => boolean;
}) {
  const onSort = vi.fn();
  render(
    <DataTable
      label="Deals"
      columns={columns}
      rows={rows}
      sort={props.sort ?? 'name'}
      dir={props.dir ?? 'asc'}
      onSort={onSort}
      pending={props.pending}
      actions={
        props.withActions
          ? (deal) => (
              <button type="button" aria-label={`Edit ${deal.name}`}>
                Edit
              </button>
            )
          : undefined
      }
    />,
  );
  return { onSort, table: screen.getByRole('table', { name: 'Deals' }) };
}

const cellsOf = (row: HTMLElement) =>
  within(row)
    .getAllByRole('cell')
    .map((cell) => cell.textContent);

describe('DataTable (TB1, TB3, TB5)', () => {
  it('lays out a row for each record, under the column headings', () => {
    const { table } = renderTable({});
    const headings = within(table)
      .getAllByRole('columnheader')
      .map((heading) => heading.textContent);
    expect(headings).toEqual(['Name', 'Value', 'Stage']);
    const [, first, second] = within(table).getAllByRole('row');
    expect(cellsOf(first)).toEqual(['Brightwater annual subscription', '$12,500', 'Proposal']);
    expect(cellsOf(second)).toEqual(['Northwind pilot', '$4,000', 'New']);
  });

  it('says which column it is sorted by, and which way', () => {
    const { table } = renderTable({ sort: 'value', dir: 'desc' });
    expect(within(table).getByRole('columnheader', { name: 'Value' })).toHaveAttribute('aria-sort', 'descending');
    expect(within(table).getByRole('columnheader', { name: 'Name' })).not.toHaveAttribute('aria-sort');
  });

  it('says when it is sorted from low to high', () => {
    const { table } = renderTable({ sort: 'name', dir: 'asc' });
    expect(within(table).getByRole('columnheader', { name: 'Name' })).toHaveAttribute('aria-sort', 'ascending');
  });

  it('sorts by a column when its heading is pressed', async () => {
    const user = userEvent.setup({ delay: null });
    const { onSort, table } = renderTable({});
    await user.click(within(table).getByRole('button', { name: 'Value' }));
    await user.click(within(table).getByRole('button', { name: 'Name' }));
    expect(onSort.mock.calls).toEqual([['value'], ['name']]);
  });

  it("has no sort button on a column that can't be sorted", () => {
    const { table } = renderTable({});
    expect(within(table).getByRole('columnheader', { name: 'Stage' })).toBeInTheDocument();
    expect(within(table).queryByRole('button', { name: 'Stage' })).not.toBeInTheDocument();
  });

  it('ends each row with its actions, under a heading only screen readers hear', () => {
    const { table } = renderTable({ withActions: true });
    expect(within(table).getByRole('columnheader', { name: 'Actions' })).toBeInTheDocument();
    expect(within(table).getByRole('button', { name: 'Edit Brightwater annual subscription' })).toBeInTheDocument();
    expect(within(table).getByRole('button', { name: 'Edit Northwind pilot' })).toBeInTheDocument();
  });

  it('shows a record that is still being saved alongside the others', () => {
    const { table } = renderTable({ pending: (deal) => deal.id === 2 });
    const [, saved, saving] = within(table).getAllByRole('row');
    expect(saving).toHaveAttribute('data-pending', 'true');
    expect(saved).not.toHaveAttribute('data-pending');
    expect(cellsOf(saving)).toEqual(['Northwind pilot', '$4,000', 'New']);
  });
});
