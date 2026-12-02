import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Pencil, Trash2 } from 'lucide-react';
import { dealImpact, useDealList, useDeleteDeal } from '../api/deals';
import type { Deal } from '../api/types';
import { IconButton } from '../components/Button';
import { LateChip, StageChip } from '../components/Chip';
import { useConfirmDelete } from '../components/ConfirmDelete';
import { DataTable, type Column } from '../components/DataTable';
import { RecordLink } from '../components/Links';
import { TableScreen } from '../components/TableScreen';
import s from '../components/Table.module.css';
import { DealForm } from '../forms/DealForm';
import { dealDeleteText } from '../lib/deleteText';
import { longDate, money, percent } from '../lib/format';
import { TABLE_DEFAULTS, useTableParams, type TableDefaults } from '../lib/useTableParams';

const DEFAULTS: TableDefaults = TABLE_DEFAULTS.deals;

/** A late deal shows a Late chip beside its close date (TB7). */
export function CloseDate({ deal }: { deal: Pick<Deal, 'close_date' | 'is_late'> }) {
  if (!deal.close_date) return <span className={s.none}>None</span>;
  return (
    <span className={s.dateCell}>
      {deal.is_late && <LateChip />}
      <span className={deal.is_late ? s.late : undefined}>{longDate(deal.close_date)}</span>
    </span>
  );
}

export function Deals() {
  const { params, setQuery, sortBy, setPage } = useTableParams(DEFAULTS);
  const list = useDealList(params);
  const remove = useDeleteDeal();
  const { ask, dialog } = useConfirmDelete();
  const [form, setForm] = useState<{ open: boolean; deal?: Deal }>({ open: false });

  const columns = useMemo<Column<Deal>[]>(
    () => [
      {
        id: 'name',
        header: 'Name',
        width: '22%',
        cell: (d) =>
          d.id < 0 ? (
            <span className={s.name}>{d.name}</span>
          ) : (
            <Link className={s.name} to={`/deals/${d.id}`}>
              {d.name}
            </Link>
          ),
      },
      {
        id: 'organization',
        header: 'Organization',
        width: '17%',
        cell: (d) => <RecordLink to="/organizations" record={d.organization} none="No organization" />,
      },
      {
        id: 'contact',
        header: 'Main contact',
        width: '14%',
        cell: (d) => <RecordLink to="/contacts" record={d.contact} none="No contact" />,
      },
      { id: 'stage', header: 'Stage', width: '12%', cell: (d) => <StageChip stage={d.stage} /> },
      { id: 'value', header: 'Value', numeric: true, width: '10%', cell: (d) => money(d.value) },
      { id: 'probability', header: 'Probability', numeric: true, width: '9%', cell: (d) => percent(d.probability) },
      { id: 'close_date', header: 'Close date', numeric: true, width: '16%', cell: (d) => <CloseDate deal={d} /> },
    ],
    [],
  );

  return (
    <>
      <TableScreen
        title="Deals"
        noun="deals"
        total={list.data?.total}
        page={list.data?.page ?? params.page}
        pageSize={list.data?.page_size ?? 25}
        onPage={setPage}
        q={params.q}
        onSearch={setQuery}
        searchLabel="Search deals"
        addLabel="Add deal"
        onAdd={() => setForm({ open: true })}
        loading={list.isPending}
        error={list.isError && !list.data}
      >
        <DataTable
          label="Deals"
          columns={columns}
          rows={list.data?.items ?? []}
          sort={params.sort}
          dir={params.dir}
          onSort={sortBy}
          pending={(d) => d.id < 0}
          actions={(d) =>
            d.id < 0 ? null : (
              <>
                <IconButton label="Edit" onClick={() => setForm({ open: true, deal: d })}>
                  <Pencil size={16} />
                </IconButton>
                <IconButton
                  label="Delete"
                  tone="danger"
                  onClick={() =>
                    ask({
                      loadImpact: () => dealImpact(d.id),
                      text: (impact) => dealDeleteText(d.name, impact),
                      onDelete: () => remove.mutate({ id: d.id, name: d.name }),
                    })
                  }
                >
                  <Trash2 size={16} />
                </IconButton>
              </>
            )
          }
        />
      </TableScreen>
      <DealForm open={form.open} onOpenChange={(open) => setForm((f) => ({ ...f, open }))} deal={form.deal} />
      {dialog}
    </>
  );
}
