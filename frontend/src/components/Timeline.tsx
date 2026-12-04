/**
 * A record's timeline, newest first (AC2 to AC6). Each entry has an icon for its type (automatic
 * entries have their own), the description, when and who added it (PE3), its follow-up with a
 * tick box, and where it was logged when that's another record. Every entry can be edited and deleted.
 */
import { memo, useState } from 'react';
import { Link } from 'react-router';
import { ArrowRightLeft, FileText, Mail, Pencil, Phone, Trash2, UserCheck } from 'lucide-react';
import { useDeleteActivity, useTickFollowUp } from '../api/activities';
import type { TimelineKind } from '../api/keys';
import { useTimeline } from '../api/timeline';
import type { Activity, RecordRef } from '../api/types';
import { ActivityForm } from '../forms/ActivityForm';
import { activityDeleteText } from '../lib/deleteText';
import { dateTime, daysUntil, followUpLabel, personName } from '../lib/format';
import { entryLook } from '../lib/stages';
import { Button, IconButton } from './Button';
import { useConfirmDelete } from './ConfirmDelete';
import { Dot } from './Dot';
import { EmptyState } from './EmptyState';
import { Panel } from './Panel';
import s from './Timeline.module.css';

export const ENTRY_ICON = {
  note: FileText,
  call: Phone,
  email: Mail,
  stage: ArrowRightLeft,
  customer: UserCheck,
} as const;
export const ENTRY_NAME = {
  note: 'Note',
  call: 'Call',
  email: 'Email',
  stage: 'Stage change',
  customer: 'Became a customer',
} as const;

export function EntryIcon({ entry }: { entry: Pick<Activity, 'type' | 'kind'> }) {
  const look = entryLook(entry.type, entry.kind);
  const Icon = ENTRY_ICON[look];
  return (
    <span className={s.icon} data-look={look} title={ENTRY_NAME[look]}>
      <Icon size={16} aria-hidden="true" />
      <span className="visually-hidden">{ENTRY_NAME[look]}</span>
    </span>
  );
}

/** "on Brightwater annual subscription" or "with Maya Chen". */
export function WhereLogged({ record }: { record: RecordRef }) {
  const to = record.kind === 'deal' ? `/deals/${record.id}` : `/contacts/${record.id}`;
  return (
    <Link className={s.where} to={to}>
      {record.kind === 'deal' ? 'on ' : 'with '}
      {record.name}
    </Link>
  );
}

type EntryProps = {
  entry: Activity;
  showWhere: boolean;
  onEdit: (entry: Activity) => void;
  onDelete: (entry: Activity) => void;
  onTick: (entry: Activity, done: boolean) => void;
};

const Entry = memo(function Entry({ entry, showWhere, onEdit, onDelete, onTick }: EntryProps) {
  const pending = entry.id < 0;
  const overdue = !!entry.follow_up_date && !entry.done && daysUntil(entry.follow_up_date) < 0;
  return (
    <li className={s.entry} data-pending={pending || undefined}>
      <EntryIcon entry={entry} />
      <div className={s.body}>
        <p className={s.description}>{entry.description}</p>
        <div className={s.meta}>
          <span>
            <time className={s.when} dateTime={entry.occurred_at}>
              {dateTime(entry.occurred_at)}
            </time>
            <span className={s.by}>
              {' '}
              <Dot /> {personName(entry.added_by)}
            </span>
          </span>
          {showWhere && <WhereLogged record={entry.record} />}
        </div>
        {entry.follow_up_date && (
          <label className={s.followUp} data-overdue={overdue || undefined} data-done={entry.done || undefined}>
            <input
              type="checkbox"
              checked={entry.done}
              disabled={pending}
              onChange={(e) => onTick(entry, e.target.checked)}
              aria-label={
                entry.done ? `Follow-up done: ${entry.description}` : `Mark follow-up done: ${entry.description}`
              }
            />
            <span>{followUpLabel(entry.follow_up_date, entry.done)}</span>
          </label>
        )}
      </div>
      {!pending && (
        <div className={s.actions}>
          <IconButton label="Edit activity" onClick={() => onEdit(entry)}>
            <Pencil size={15} />
          </IconButton>
          <IconButton label="Delete activity" tone="danger" onClick={() => onDelete(entry)}>
            <Trash2 size={15} />
          </IconButton>
        </div>
      )}
    </li>
  );
});

type Props = {
  kind: TimelineKind;
  id: number;
  /** The record whose page this is: entries logged on it don't say where they were logged. */
  self?: RecordRef;
  /** False while the page is being left after its record was deleted. */
  enabled?: boolean;
};

export function Timeline({ kind, id, self, enabled = true }: Props) {
  const timeline = useTimeline(kind, id, enabled);
  const remove = useDeleteActivity();
  const tick = useTickFollowUp();
  const { ask, dialog } = useConfirmDelete();
  const [editing, setEditing] = useState<Activity | null>(null);
  const entries = timeline.data?.pages.flatMap((p) => p.items) ?? [];

  const isSelf = (record: RecordRef) => !!self && record.kind === self.kind && record.id === self.id;

  return (
    <Panel title="Timeline" aside="Newest first" className={s.panel}>
      {timeline.isPending ? (
        <p className={s.loading}>Loading the timeline</p>
      ) : entries.length === 0 ? (
        <EmptyState
          compact
          title="No activity yet"
          body={
            kind === 'organizations'
              ? 'Activities logged on its contacts and deals show here.'
              : 'Log a note, call or email to start the timeline.'
          }
        />
      ) : (
        <ol className={s.list}>
          {entries.map((entry) => (
            <Entry
              key={entry.id}
              entry={entry}
              showWhere={!isSelf(entry.record)}
              onEdit={setEditing}
              onDelete={(e) => ask({ text: () => activityDeleteText(), onDelete: () => remove.mutate({ id: e.id }) })}
              onTick={(e, done) => tick.mutate({ id: e.id, done, description: e.description })}
            />
          ))}
        </ol>
      )}
      {timeline.hasNextPage && (
        <div className={s.more}>
          <Button onClick={() => void timeline.fetchNextPage()} disabled={timeline.isFetchingNextPage}>
            Show more
          </Button>
        </div>
      )}
      {editing && (
        <ActivityForm
          open
          onOpenChange={(open) => !open && setEditing(null)}
          record={editing.record}
          activity={editing}
        />
      )}
      {dialog}
    </Panel>
  );
}
