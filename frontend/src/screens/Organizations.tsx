import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Pencil, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { keys } from '../api/keys';
import { organizationImpact, useDeleteOrganization, useOrganizationList } from '../api/organizations';
import type { OrganizationDetail, OrganizationRow } from '../api/types';
import { IconButton } from '../components/Button';
import { useConfirmDelete } from '../components/ConfirmDelete';
import { DataTable, type Column } from '../components/DataTable';
import { Website } from '../components/Links';
import { TableScreen } from '../components/TableScreen';
import s from '../components/Table.module.css';
import { OrganizationForm } from '../forms/OrganizationForm';
import { organizationDeleteText } from '../lib/deleteText';
import { count, money } from '../lib/format';
import { TABLE_DEFAULTS, useTableParams, type TableDefaults } from '../lib/useTableParams';

const DEFAULTS: TableDefaults = TABLE_DEFAULTS.organizations;

export function Organizations() {
  const { params, setQuery, sortBy, setPage } = useTableParams(DEFAULTS);
  const list = useOrganizationList(params);
  const remove = useDeleteOrganization();
  const { ask, dialog } = useConfirmDelete();
  const qc = useQueryClient();
  const [form, setForm] = useState<{ open: boolean; organization?: OrganizationDetail }>({ open: false });

  const columns = useMemo<Column<OrganizationRow>[]>(
    () => [
      {
        id: 'name',
        header: 'Name',
        width: '26%',
        cell: (o) =>
          o.id < 0 ? (
            <span className={s.name}>{o.name}</span>
          ) : (
            <Link className={s.name} to={`/organizations/${o.id}`}>
              {o.name}
            </Link>
          ),
      },
      { id: 'industry', header: 'Industry', cell: (o) => o.industry ?? <span className={s.none}>None</span> },
      { id: 'website', header: 'Website', width: '22%', cell: (o) => <Website url={o.website} /> },
      { id: 'contacts', header: 'Contacts', numeric: true, width: '10%', cell: (o) => count(o.contact_count) },
      { id: 'open_deals', header: 'Open deals', numeric: true, width: '11%', cell: (o) => count(o.open_count) },
      { id: 'open_value', header: 'Open value', numeric: true, width: '13%', cell: (o) => money(o.open_value) },
    ],
    [],
  );

  const edit = async (row: OrganizationRow) => {
    const organization = await qc.fetchQuery({
      queryKey: keys.organization(row.id),
      queryFn: () => api.get<OrganizationDetail>(`/organizations/${row.id}`),
    });
    setForm({ open: true, organization });
  };

  return (
    <>
      <TableScreen
        title="Organizations"
        noun="organizations"
        total={list.data?.total}
        page={list.data?.page ?? params.page}
        pageSize={list.data?.page_size ?? 25}
        onPage={setPage}
        q={params.q}
        onSearch={setQuery}
        searchLabel="Search organizations"
        addLabel="Add organization"
        onAdd={() => setForm({ open: true })}
        loading={list.isPending}
        error={list.isError && !list.data}
      >
        <DataTable
          label="Organizations"
          columns={columns}
          rows={list.data?.items ?? []}
          sort={params.sort}
          dir={params.dir}
          onSort={sortBy}
          pending={(o) => o.id < 0}
          actions={(o) =>
            o.id < 0 ? null : (
              <>
                <IconButton label="Edit" onClick={() => void edit(o)}>
                  <Pencil size={16} />
                </IconButton>
                <IconButton
                  label="Delete"
                  tone="danger"
                  onClick={() =>
                    ask({
                      loadImpact: () => organizationImpact(o.id),
                      text: (impact) => organizationDeleteText(o.name, impact),
                      onDelete: () => remove.mutate({ id: o.id, name: o.name }),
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
      <OrganizationForm
        open={form.open}
        onOpenChange={(open) => setForm((f) => ({ ...f, open }))}
        organization={form.organization}
      />
      {dialog}
    </>
  );
}
