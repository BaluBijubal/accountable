import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-react';
import { ApiError } from '../api/client';
import { organizationImpact, useDeleteOrganization, useOrganization } from '../api/organizations';
import { Button } from '../components/Button';
import { Chip, LateChip, StageChip, StatusChip } from '../components/Chip';
import { useConfirmDelete } from '../components/ConfirmDelete';
import { EmptyState } from '../components/EmptyState';
import { Website } from '../components/Links';
import { AddedAndChanged } from '../components/AddedAndChanged';
import { Panel } from '../components/Panel';
import { RecordMissing } from '../components/RecordMissing';
import { Timeline } from '../components/Timeline';
import { ContactForm } from '../forms/ContactForm';
import { DealForm } from '../forms/DealForm';
import { OrganizationForm } from '../forms/OrganizationForm';
import { organizationDeleteText } from '../lib/deleteText';
import { longDate, money, plural } from '../lib/format';
import s from './RecordPage.module.css';

/** An organization's details, figures, contacts and deals, and its timeline (RP1). */
export function OrganizationPage() {
  const id = Number(useParams().id);
  // Set when this record is deleted: the page stops asking for it while it's left.
  const [leaving, setLeaving] = useState(false);
  const org = useOrganization(id, !leaving);
  const navigate = useNavigate();
  const remove = useDeleteOrganization();
  const { ask, dialog } = useConfirmDelete();
  const [open, setOpen] = useState<'edit' | 'contact' | 'deal' | null>(null);

  if (!Number.isInteger(id) || (org.error instanceof ApiError && org.error.notFound))
    return <RecordMissing kind="organization" />;
  if (org.isError)
    return (
      <EmptyState
        title="Couldn't load the organization"
        body="Check that Accountable is still running, then refresh the page."
      />
    );
  if (!org.data) return null;
  const o = org.data;
  const self = { id: o.id, name: o.name };

  return (
    <>
      <Link className={s.back} to="/organizations">
        <ArrowLeft size={15} aria-hidden="true" />
        Organizations
      </Link>
      <header className={s.head}>
        <h1 className={s.title}>{o.name}</h1>
        {o.industry && (
          <span className={s.chips}>
            <Chip>{o.industry}</Chip>
          </span>
        )}
        <div className={s.headActions}>
          <Button icon={<Plus size={16} aria-hidden="true" />} onClick={() => setOpen('contact')}>
            Add contact
          </Button>
          <Button icon={<Plus size={16} aria-hidden="true" />} onClick={() => setOpen('deal')}>
            Add deal
          </Button>
          <Button icon={<Pencil size={15} aria-hidden="true" />} onClick={() => setOpen('edit')}>
            Edit
          </Button>
          <Button
            icon={<Trash2 size={15} aria-hidden="true" />}
            onClick={() =>
              ask({
                loadImpact: () => organizationImpact(o.id),
                text: (impact) => organizationDeleteText(o.name, impact),
                // Leave the page first, so nothing on it asks for the deleted record (DE3).
                onDelete: () => {
                  setLeaving(true);
                  void Promise.resolve(navigate('/organizations')).then(() =>
                    remove.mutate({ id: o.id, name: o.name }),
                  );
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
          <Panel>
            <div className={s.figures}>
              <div className={s.figure}>
                <span>Open pipeline</span>
                <b>{money(o.open_value)}</b>
                <small>{plural(o.open_count, 'open deal', 'open deals')}</small>
              </div>
              <div className={s.figure}>
                <span>Revenue won</span>
                <b>{money(o.won_value)}</b>
                <small>All time</small>
              </div>
            </div>
          </Panel>
          <Panel title="Details">
            <dl className={s.details}>
              <dt>Website</dt>
              <dd>
                <Website url={o.website} />
              </dd>
              <dt>Industry</dt>
              <dd>{o.industry ?? <span className={s.none}>None</span>}</dd>
              <dt>Notes</dt>
              <dd className={s.notes}>{o.notes ?? <span className={s.none}>None</span>}</dd>
              <AddedAndChanged record={o} />
            </dl>
          </Panel>
          <Panel title="Contacts" aside={plural(o.contacts.length, 'contact', 'contacts')}>
            {o.contacts.length === 0 ? (
              <p className={s.emptyLine}>No contacts yet.</p>
            ) : (
              <ul className={s.linked}>
                {o.contacts.map((c) => (
                  <li key={c.id}>
                    <Link className={s.linkedName} to={`/contacts/${c.id}`}>
                      {c.name}
                    </Link>
                    <span className={s.linkedSub}>{c.job_title ?? 'No job title'}</span>
                    <span className={s.linkedRight}>
                      <StatusChip status={c.status} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Deals" aside={plural(o.deals.length, 'deal', 'deals')}>
            <DealList deals={o.deals} />
          </Panel>
        </div>
        <Timeline kind="organizations" id={o.id} enabled={!leaving} />
      </div>

      <OrganizationForm open={open === 'edit'} onOpenChange={(v) => setOpen(v ? 'edit' : null)} organization={o} />
      <ContactForm open={open === 'contact'} onOpenChange={(v) => setOpen(v ? 'contact' : null)} organization={self} />
      <DealForm open={open === 'deal'} onOpenChange={(v) => setOpen(v ? 'deal' : null)} organization={self} />
      {dialog}
    </>
  );
}

type DealLine = {
  id: number;
  name: string;
  stage: Parameters<typeof StageChip>[0]['stage'];
  value: number;
  close_date: string | null;
  is_late: boolean;
};

/** Linked deals: name, stage, value, close date and Late (RP1, RP2). */
export function DealList({ deals }: { deals: DealLine[] }) {
  if (deals.length === 0) return <p className={s.emptyLine}>No deals yet.</p>;
  return (
    <ul className={s.linked}>
      {deals.map((d) => (
        <li key={d.id}>
          <Link className={s.linkedName} to={`/deals/${d.id}`}>
            {d.name}
          </Link>
          <span className={s.linkedSub}>
            <StageChip stage={d.stage} />
          </span>
          <span className={s.linkedRight}>
            <span className={s.money}>{money(d.value)}</span>
            {d.close_date && (
              <span className={d.is_late ? `${s.dateLine} ${s.late}` : s.dateLine}>
                {d.is_late && <LateChip />}
                {longDate(d.close_date)}
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
