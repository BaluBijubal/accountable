import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowLeft, NotebookPen, Pencil, Trash2 } from 'lucide-react';
import { ApiError } from '../api/client';
import { contactImpact, useContact, useDeleteContact } from '../api/contacts';
import { Button } from '../components/Button';
import { StatusChip } from '../components/Chip';
import { useConfirmDelete } from '../components/ConfirmDelete';
import { EmptyState } from '../components/EmptyState';
import { RecordLink } from '../components/Links';
import { AddedAndChanged } from '../components/AddedAndChanged';
import { Panel } from '../components/Panel';
import { RecordMissing } from '../components/RecordMissing';
import { Timeline } from '../components/Timeline';
import { ActivityForm } from '../forms/ActivityForm';
import { ContactForm } from '../forms/ContactForm';
import { contactDeleteText } from '../lib/deleteText';
import { plural } from '../lib/format';
import { DealList } from './OrganizationPage';
import s from './RecordPage.module.css';

/** A contact's details, status, organization and deals, and their timeline (RP2). */
export function ContactPage() {
  const id = Number(useParams().id);
  // Set when this record is deleted: the page stops asking for it while it's left.
  const [leaving, setLeaving] = useState(false);
  const contact = useContact(id, !leaving);
  const navigate = useNavigate();
  const remove = useDeleteContact();
  const { ask, dialog } = useConfirmDelete();
  const [open, setOpen] = useState<'edit' | 'log' | null>(null);

  if (!Number.isInteger(id) || (contact.error instanceof ApiError && contact.error.notFound))
    return <RecordMissing kind="contact" />;
  if (contact.isError)
    return (
      <EmptyState
        title="Couldn't load the contact"
        body="Check that Accountable is still running, then refresh the page."
      />
    );
  if (!contact.data) return null;
  const c = contact.data;
  const self = { kind: 'contact' as const, id: c.id, name: c.name };

  return (
    <>
      <Link className={s.back} to="/contacts">
        <ArrowLeft size={15} aria-hidden="true" />
        Contacts
      </Link>
      <header className={s.head}>
        <h1 className={s.title}>{c.name}</h1>
        <span className={s.chips}>
          <StatusChip status={c.status} />
        </span>
        <div className={s.headActions}>
          <Button variant="primary" icon={<NotebookPen size={16} aria-hidden="true" />} onClick={() => setOpen('log')}>
            Log activity
          </Button>
          <Button icon={<Pencil size={15} aria-hidden="true" />} onClick={() => setOpen('edit')}>
            Edit
          </Button>
          <Button
            icon={<Trash2 size={15} aria-hidden="true" />}
            onClick={() =>
              ask({
                loadImpact: () => contactImpact(c.id),
                text: (impact) => contactDeleteText(c.name, impact),
                // Leave the page first, so nothing on it asks for the deleted record (DE3).
                onDelete: () => {
                  setLeaving(true);
                  void Promise.resolve(navigate('/contacts')).then(() => remove.mutate({ id: c.id, name: c.name }));
                },
              })
            }
          >
            Delete
          </Button>
        </div>
      </header>

      <div className={s.columns}>
        <div className={s.stack}>
          <Panel title="Details">
            <dl className={s.details}>
              <dt>Organization</dt>
              <dd>
                <RecordLink to="/organizations" record={c.organization} none="No organization" />
              </dd>
              <dt>Job title</dt>
              <dd>{c.job_title ?? <span className={s.none}>None</span>}</dd>
              <dt>Email</dt>
              <dd>
                {c.email ? (
                  <a className={s.link} href={`mailto:${c.email}`}>
                    {c.email}
                  </a>
                ) : (
                  <span className={s.none}>None</span>
                )}
              </dd>
              <dt>Phone</dt>
              <dd className="mono">{c.phone ?? <span className={s.none}>None</span>}</dd>
              <dt>Status</dt>
              <dd>
                <StatusChip status={c.status} />
              </dd>
              <AddedAndChanged record={c} />
            </dl>
          </Panel>
          <Panel title="Deals" aside={`${plural(c.deals.length, 'deal', 'deals')} as main contact`}>
            <DealList deals={c.deals} />
          </Panel>
        </div>
        <Timeline kind="contacts" id={c.id} self={self} enabled={!leaving} />
      </div>

      <ContactForm open={open === 'edit'} onOpenChange={(v) => setOpen(v ? 'edit' : null)} contact={c} />
      <ActivityForm open={open === 'log'} onOpenChange={(v) => setOpen(v ? 'log' : null)} record={self} />
      {dialog}
    </>
  );
}
