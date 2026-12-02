/**
 * A card on the board (PL2): the deal's name, organization, value, close date and probability,
 * with the probability as a thin bar in the stage's color. A late deal has a Late chip beside its
 * value and its close date in Raspberry. A won or lost card shows "Won Dec 1" in place of the date
 * and probability. The card's look is memoized, so a drag only redraws the cards that move.
 */
import { memo, type CSSProperties, type HTMLAttributes, type Ref } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { PipelineCard, Stage } from '../../api/types';
import { LateChip } from '../../components/Chip';
import { closedLabel, longDate, money, percent } from '../../lib/format';
import { STAGE, isClosed } from '../../lib/stages';
import s from './Pipeline.module.css';

type FaceProps = { card: PipelineCard; stage: Stage };

/** What a card shows. Memoized on the card's data and stage. */
export const CardFace = memo(function CardFace({ card, stage }: FaceProps) {
  const closed = isClosed(stage);
  return (
    <>
      <div className={s.cardName}>{card.name}</div>
      <div className={s.cardOrg}>{card.organization?.name ?? 'No organization'}</div>
      <div className={s.cardValue}>
        <span>{money(card.value)}</span>
        {card.is_late && <LateChip />}
      </div>
      {closed ? (
        <div className={`${s.cardMeta} ${s.closed}`}>
          {card.close_date ? closedLabel(stage as 'won' | 'lost', card.close_date) : STAGE[stage].name}
        </div>
      ) : (
        <>
          <div className={s.meter} aria-hidden="true">
            <i style={{ width: `${card.probability}%`, background: STAGE[stage].color }} />
          </div>
          <div className={s.cardMeta}>
            <span className={card.is_late ? s.lateDate : undefined}>
              {card.close_date ? longDate(card.close_date) : 'No close date'}
            </span>
            <span className={s.prob}>
              {percent(card.probability)}
              <span className="visually-hidden"> probability</span>
            </span>
          </div>
        </>
      )}
    </>
  );
});

type ShellProps = HTMLAttributes<HTMLDivElement> & {
  card: PipelineCard;
  stage: Stage;
  innerRef?: Ref<HTMLDivElement>;
  /** placeholder: where the dragged card will land. lifted: the dragged copy. ghost: its faded old place. */
  state?: 'placeholder' | 'lifted' | 'ghost';
};

/** The card's box. Plain, so the dragged copy and the cards in the columns look the same. */
export function CardShell({ card, stage, innerRef, state, className, ...props }: ShellProps) {
  // Only the card in its column is the deal; the copies are for the eye.
  const copy = state === 'lifted' || state === 'ghost';
  return (
    <div
      ref={innerRef}
      className={[
        s.card,
        card.is_late ? s.isLate : '',
        state === 'placeholder' ? s.placeholder : '',
        state === 'lifted' ? s.lifted : '',
        state === 'ghost' ? s.ghost : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      data-deal-id={copy ? undefined : card.id}
      aria-hidden={copy ? true : undefined}
      {...props}
    >
      <CardFace card={card} stage={stage} />
    </div>
  );
}

type SortableProps = { card: PipelineCard; stage: Stage; onOpen: (id: number) => void; reducedMotion: boolean };

/** A card in a column: it can be dragged, moved with the keyboard, and clicked to open the deal. */
export const SortableCard = memo(function SortableCard({ card, stage, onOpen, reducedMotion }: SortableProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
    data: { stage },
    transition: reducedMotion ? null : { duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  });
  const style: CSSProperties = { transform: CSS.Translate.toString(transform), transition };
  return (
    <CardShell
      card={card}
      stage={stage}
      innerRef={setNodeRef}
      state={isDragging ? 'placeholder' : undefined}
      style={style}
      {...attributes}
      {...listeners}
      onClick={() => card.id > 0 && onOpen(card.id)}
      onKeyDown={(event) => {
        // Space picks the card up (the keyboard sensor); Enter opens the deal.
        if (event.key === 'Enter' && card.id > 0) onOpen(card.id);
        listeners?.onKeyDown?.(event);
      }}
    />
  );
});
