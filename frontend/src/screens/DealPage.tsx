import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowLeft, NotebookPen, Pencil, Trash2 } from 'lucide-react';
import { ApiError } from '../api/client';
import { dealImpact, useDeal, useDeleteDeal, useMoveDeal } from '../api/deals';
import type { Stage } from '../api/types';
import { Button } from '../components/Button';
import { LateChip, StageChip } from '../components/Chip';
import { useConfirmDelete } from '../components/ConfirmDelete';
import { EmptyState } from '../components/EmptyState';
import { RecordLink } from '../components/Links';
import { AddedAndChanged } from '../components/AddedAndChanged';
import { Panel } from '../components/Panel';
import { RecordMissing } from '../components/RecordMissing';
import { Timeline } from '../components/Timeline';
import { ActivityForm } from '../forms/ActivityForm';
import { DealForm } from '../forms/DealForm';
import { dealDeleteText } from '../lib/deleteText';
import { longDate, money, percent } from '../lib/format';
import { STAGE, STAGES, isOpen } from '../lib/stages';
import s from './RecordPage.module.css';

/** A deal's figures, organization and main contact, its row of stages, and its timeline (RP3). */
export function DealPage() {
  const id = Number(useParams().id);
  // Set when this record is deleted: the page stops asking for it while it's left.
  const [leaving, setLeaving] = useState(false);
  const deal = useDeal(id, !leaving);
  const navigate = useNavigate();
  const remove = useDeleteDeal();
  const move = useMoveDeal();
  const { ask, dialog } = useConfirmDelete();
  const [open, setOpen] = useState<'edit' | 'log' | null>(null);

  if (!Number.isInteger(id) || (deal.error instanceof ApiError && deal.error.notFound))
    return <RecordMissing kind="deal" />;
  if (deal.isError)
    return (
      <EmptyState
        title="Couldn't load the deal"
        body="Check that Accountable is still running, then refresh the page."
      />
    );
  if (!deal.data) return null;
  const d = deal.data;
  const self = { kind: 'deal' as const, id: d.id, name: d.name };

  // Clicking a stage moves the deal there, to the top of its column, as a drag does (ST1 to ST4).
  const moveTo = (stage: Stage) => {
    if (stage !== d.stage) move.mutate({ id: d.id, stage, afterId: null, from: d.stage });
  };

  return (
    <>
      <Link className={s.back} to="/deals">
        <ArrowLeft size={15} aria-hidden="true" />
        Deals
      </Link>
      <header className={s.head}>
        <h1 className={s.title}>{d.name}</h1>
        <span className={s.chips}>
          <StageChip stage={d.stage} />
          {d.is_late && <LateChip />}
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
                loadImpact: () => dealImpact(d.id),
                text: (impact) => dealDeleteText(d.name, impact),
                // Leave the page first, so nothing on it asks for the deleted record (DE3).
                onDelete: () => {
                  setLeaving(true);
                  void Promise.resolve(navigate('/deals')).then(() => remove.mutate({ id: d.id, name: d.name }));
                },
              })
            }
          >
            Delete
          </Button>
        </div>
      </header>

      <nav className={s.stages} aria-label="Stage">
        {STAGES.map((stage) => {
          const current = stage === d.stage;
          return (
            <button
              key={stage}
              type="button"
              className={s.stage}
              aria-current={current ? 'step' : undefined}
              style={current ? { background: STAGE[stage].tint } : undefined}
              onClick={() => moveTo(stage)}
              title={current ? `${STAGE[stage].name}, the current stage` : `Move to ${STAGE[stage].name}`}
            >
              <i style={{ background: STAGE[stage].color }} aria-hidden="true" />
              {STAGE[stage].name}
            </button>
          );
        })}
      </nav>

      <div className={s.columns}>
        <div className={s.stack}>
          <Panel>
            <div className={s.figures}>
              <div className={s.figure}>
                <span>Value</span>
                <b>{money(d.value)}</b>
              </div>
              <div className={s.figure}>
                <span>Probability</span>
                <b>{percent(d.probability)}</b>
              </div>
              {isOpen(d.stage) && (
                <div className={s.figure}>
                  <span>Expected revenue</span>
                  <b>{money(d.expected)}</b>
                </div>
              )}
              <div className={s.figure}>
                <span>{d.stage === 'won' ? 'Won on' : d.stage === 'lost' ? 'Lost on' : 'Close date'}</span>
                <b className={d.is_late ? s.late : undefined} style={{ fontSize: 18 }}>
                  {d.close_date ? longDate(d.close_date) : 'None'}
                </b>
                {d.is_late && (
                  <small>
                    <LateChip />
                  </small>
                )}
              </div>
            </div>
          </Panel>
          <Panel title="Details">
            <dl className={s.details}>
              <dt>Organization</dt>
              <dd>
                <RecordLink to="/organizations" record={d.organization} none="No organization" />
              </dd>
              <dt>Main contact</dt>
              <dd>
                <RecordLink to="/contacts" record={d.contact} none="No contact" />
              </dd>
              <dt>Stage</dt>
              <dd>
                <StageChip stage={d.stage} />
              </dd>
              <AddedAndChanged record={d} />
            </dl>
          </Panel>
        </div>
        <Timeline kind="deals" id={d.id} self={self} enabled={!leaving} />
      </div>

      <DealForm open={open === 'edit'} onOpenChange={(v) => setOpen(v ? 'edit' : null)} deal={d} />
      <ActivityForm open={open === 'log'} onOpenChange={(v) => setOpen(v ? 'log' : null)} record={self} />
      {dialog}
    </>
  );
}
