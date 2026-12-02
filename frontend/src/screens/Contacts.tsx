import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Pencil, Trash2 } from 'lucide-react';
import { contactImpact, useContactList, useDeleteContact } from '../api/contacts';
import type { Contact, Status } from '../api/types';
import { IconButton } from '../components/Button';
import { StatusChip } from '../components/Chip';
import { useConfirmDelete } from '../components/ConfirmDelete';
import { DataTable, type Column } from '../components/DataTable';
import { RecordLink } from '../components/Links';
import { StatusFilter } from '../components/StatusFilter';
import { TableScreen } from '../components/TableScreen';
import s from '../components/Table.module.css';
import { ContactForm } from '../forms/ContactForm';
import { contactDeleteText } from '../lib/deleteText';
import { STATUS } from '../lib/stages';
import { TABLE_DEFAULTS, useTableParams, type TableDefaults } from '../lib/useTableParams';

const DEFAULTS: TableDefaults = TABLE_DEFAULTS.contacts;

export function Contacts() {
  const { params, setQuery, sortBy, setPage, setStatus } = useTableParams(DEFAULTS);
  const list = useContactList(params);
  const remove = useDeleteContact();
  const { ask, dialog } = useConfirmDelete();
  const [form, setForm] = useState<{ open: boolean; contact?: Contact }>({ open: false });

  const columns = useMemo<Column<Contact>[]>(
    () => [
      {
        id: 'name',
        header: 'Name',
        width: '19%',
        cell: (c) =>
          c.id < 0 ? (
            <span className={s.name}>{c.name}</span>
          ) : (
            <Link className={s.name} to={`/contacts/${c.id}`}>
              {c.name}
            </Link>
          ),
      },
      {
        id: 'organization',
        header: 'Organization',
        width: '20%',
        cell: (c) => <RecordLink to="/organizations" record={c.organization} none="No organization" />,
      },
      {
        id: 'job_title',
        header: 'Job title',
        width: '17%',
        cell: (c) => c.job_title ?? <span className={s.none}>None</span>,
      },
      { id: 'email', header: 'Email', width: '20%', cell: (c) => c.email ?? <span className={s.none}>None</span> },
      {
        id: 'phone',
        header: 'Phone',
        width: '13%',
        cell: (c) => (c.phone ? <span className="mono">{c.phone}</span> : <span className={s.none}>None</span>),
      },
      { id: 'status', header: 'Status', width: '11%', cell: (c) => <StatusChip status={c.status} /> },
    ],
    [],
  );

  const status = params.status as Status | '';
  return (
    <>
      <TableScreen
        title="Contacts"
        noun="contacts"
        total={list.data?.total}
        page={list.data?.page ?? params.page}
        pageSize={list.data?.page_size ?? 25}
        onPage={setPage}
        q={params.q}
        onSearch={setQuery}
        searchLabel="Search contacts"
        filter={<StatusFilter value={status} counts={list.data?.status_counts} onChange={setStatus} />}
        addLabel="Add contact"
        onAdd={() => setForm({ open: true })}
        emptyTitle={status ? `No ${STATUS[status].name.toLowerCase()}s yet` : undefined}
        loading={list.isPending}
        error={list.isError && !list.data}
      >
        <DataTable
          label="Contacts"
          columns={columns}
          rows={list.data?.items ?? []}
          sort={params.sort}
          dir={params.dir}
          onSort={sortBy}
          pending={(c) => c.id < 0}
          actions={(c) =>
            c.id < 0 ? null : (
              <>
                <IconButton label="Edit" onClick={() => setForm({ open: true, contact: c })}>
                  <Pencil size={16} />
                </IconButton>
                <IconButton
                  label="Delete"
                  tone="danger"
                  onClick={() =>
                    ask({
                      loadImpact: () => contactImpact(c.id),
                      text: (impact) => contactDeleteText(c.name, impact),
                      onDelete: () => remove.mutate({ id: c.id, name: c.name }),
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
      <ContactForm open={form.open} onOpenChange={(open) => setForm((f) => ({ ...f, open }))} contact={form.contact} />
      {dialog}
    </>
  );
}
