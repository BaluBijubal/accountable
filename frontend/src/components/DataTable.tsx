/**
 * The shared table, on TanStack Table in manual mode: the server searches, sorts and pages, and
 * the table lays out the columns and rows. Rows are 44px high, and numbers are right-aligned in
 * JetBrains Mono.
 */
import { useMemo, type ReactNode } from 'react';
import { tableFeatures, useTable } from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import s from './Table.module.css';

export type Column<T> = {
  /** Also the API's sort key. */
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  sortable?: boolean;
  numeric?: boolean;
  width?: string;
};

type Meta = { sortable: boolean; numeric: boolean; width?: string };

const features = tableFeatures({ columnMeta: {} as Meta });

type Props<T extends { id: number }> = {
  columns: Column<T>[];
  rows: T[];
  sort: string;
  dir: 'asc' | 'desc';
  onSort: (column: string) => void;
  /** The Edit and Delete buttons at the end of each row. */
  actions?: (row: T) => ReactNode;
  label: string;
  /** Rows that exist only on screen until the server replies. */
  pending?: (row: T) => boolean;
};

export function DataTable<T extends { id: number }>({
  columns,
  rows,
  sort,
  dir,
  onSort,
  actions,
  label,
  pending,
}: Props<T>) {
  const defs = useMemo(
    () =>
      columns.map((c) => ({
        id: c.id,
        header: c.header,
        cell: ({ row }: { row: { original: T } }) => c.cell(row.original),
        meta: { sortable: c.sortable !== false, numeric: !!c.numeric, width: c.width },
      })),
    [columns],
  );
  const table = useTable({ features, columns: defs, data: rows, getRowId: (row: T) => String(row.id) });

  return (
    <table className={s.table} aria-label={label}>
      <colgroup>
        {columns.map((c) => (
          <col key={c.id} style={c.width ? { width: c.width } : undefined} />
        ))}
        {actions && <col style={{ width: 88 }} />}
      </colgroup>
      <thead>
        {table.getHeaderGroups().map((group) => (
          <tr key={group.id}>
            {group.headers.map((header) => {
              const meta = header.column.columnDef.meta as Meta;
              const sorted = sort === header.column.id;
              return (
                <th
                  key={header.id}
                  className={meta.numeric ? s.numeric : undefined}
                  aria-sort={sorted ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}
                  scope="col"
                >
                  {meta.sortable ? (
                    <button
                      type="button"
                      className={s.sort}
                      data-sorted={sorted || undefined}
                      onClick={() => onSort(header.column.id)}
                    >
                      <table.FlexRender header={header} />
                      {sorted ? (
                        dir === 'asc' ? (
                          <ArrowUp size={14} aria-hidden="true" />
                        ) : (
                          <ArrowDown size={14} aria-hidden="true" />
                        )
                      ) : (
                        <ChevronsUpDown size={14} aria-hidden="true" className={s.sortIdle} />
                      )}
                    </button>
                  ) : (
                    <table.FlexRender header={header} />
                  )}
                </th>
              );
            })}
            {actions && (
              <th scope="col">
                <span className="visually-hidden">Actions</span>
              </th>
            )}
          </tr>
        ))}
      </thead>
      <tbody>
        {table.getRowModel().rows.map((row) => (
          <tr key={row.id} data-pending={pending?.(row.original) || undefined}>
            {row.getAllCells().map((cell) => {
              const meta = cell.column.columnDef.meta as Meta;
              return (
                <td key={cell.id} className={meta.numeric ? s.numeric : undefined}>
                  <table.FlexRender cell={cell} />
                </td>
              );
            })}
            {actions && <td className={s.actions}>{actions(row.original)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
