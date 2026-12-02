/**
 * One column of the board: a heading block in a light tint of its stage color with the stage's
 * dot, name and count, the total value, and the expected revenue or "Last 30 days", plus a white
 * + button that adds a deal at that stage (PL5, PL6). Its cards scroll on their own (PL7).
 *
 * Only the cards in view (and a few either side) are drawn, so a column of hundreds of cards
 * stays quick to drag over. The card being dragged is always drawn. See docs/STATUS.md for the
 * measurement that called for this.
 *
 * While a card from this column is over another one, a faded copy keeps its old place here (the
 * spec's "its old place fades"). The copy isn't one of the sortable cards, so it takes no drops.
 */
import { memo, useCallback, useMemo, useRef } from 'react';
import { defaultRangeExtractor, useVirtualizer, type Range } from '@tanstack/react-virtual';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Plus } from 'lucide-react';
import type { PipelineCard, PipelineColumn, Stage } from '../../api/types';
import { IconButton } from '../../components/Button';
import { columnFigures } from '../../lib/deals';
import { count, money } from '../../lib/format';
import { STAGE, isOpen } from '../../lib/stages';
import { columnDropId } from './boardOrder';
import { CardShell, SortableCard } from './DealCard';
import s from './Pipeline.module.css';

type Props = {
  stage: Stage;
  /** The column's card ids, top to bottom: the same array while its order is unchanged, so the memo holds. */
  ids: number[];
  /** Every card on the board, by id. */
  cardsById: Map<number, PipelineCard>;
  /** The column's figures from the cached board, which a drop updates at once. */
  figures: Pick<PipelineColumn, 'count' | 'value' | 'expected'> | undefined;
  onAdd: (stage: Stage) => void;
  onOpen: (id: number) => void;
  reducedMotion: boolean;
  /** The card being dragged, if it's in this column. */
  activeId: number | null;
  /** A card dragged out of this column, and where it was, while it's over another column. */
  ghost: Ghost | null;
};

export type Ghost = { card: PipelineCard; index: number };

export const Column = memo(function Column({
  stage,
  ids,
  cardsById,
  figures: saved,
  onAdd,
  onOpen,
  reducedMotion,
  activeId,
  ghost,
}: Props) {
  const info = STAGE[stage];
  const cards = useMemo(
    () => ids.map((id) => cardsById.get(id)).filter((card): card is PipelineCard => !!card),
    [ids, cardsById],
  );
  const figures = saved ?? columnFigures(stage, cards);
  // The column itself takes drops, so an empty column can be dropped into.
  const { setNodeRef } = useDroppable({ id: columnDropId(stage), data: { stage, column: true } });
  const scroller = useRef<HTMLDivElement | null>(null);
  const setScroller = useCallback(
    (node: HTMLDivElement | null) => {
      scroller.current = node;
      setNodeRef(node);
    },
    [setNodeRef],
  );
  // The rows drawn: the cards, with the faded copy back in its old place while there is one.
  const rows: (PipelineCard | Ghost)[] = ghost
    ? [...cards.slice(0, ghost.index), ghost, ...cards.slice(ghost.index)]
    : cards;
  const activeIndex = activeId === null ? -1 : rows.findIndex((r) => 'id' in r && r.id === activeId);
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => 128,
    gap: 10,
    overscan: 6,
    getItemKey: (index) => {
      const row = rows[index];
      return 'id' in row ? row.id : `ghost-${row.card.id}`;
    },
    rangeExtractor: (range: Range) => {
      const indexes = defaultRangeExtractor(range);
      if (activeIndex >= 0 && !indexes.includes(activeIndex)) indexes.push(activeIndex);
      return indexes.sort((a, b) => a - b);
    },
  });
  return (
    <section className={s.column} aria-label={info.name}>
      <header className={s.columnHead} style={{ background: info.tint }}>
        <h2 className={s.columnTitle}>
          <span className={s.columnName}>
            <i style={{ background: info.color }} aria-hidden="true" />
            {info.name}
          </span>
          <span className={s.columnCount} aria-label={`${count(figures.count)} deals`}>
            {count(figures.count)}
          </span>
        </h2>
        <div className={s.columnFigures}>
          <b>{money(figures.value)}</b>
          {isOpen(stage) ? (
            <>
              Expected <em>{money(figures.expected ?? 0)}</em>
            </>
          ) : (
            'Last 30 days'
          )}
        </div>
        <IconButton
          label={`Add deal in ${info.name}`}
          tone="light"
          className={s.columnAdd}
          onClick={() => onAdd(stage)}
        >
          <Plus size={16} />
        </IconButton>
      </header>
      <SortableContext id={stage} items={cards.map((c) => c.id)} strategy={verticalListSortingStrategy}>
        <div ref={setScroller} className={s.cards} data-stage={stage}>
          <div className={s.track} style={{ height: virtualizer.getTotalSize() }}>
            {virtualizer.getVirtualItems().map((item) => {
              const row = rows[item.index];
              return (
                <div
                  key={item.key}
                  data-index={item.index}
                  ref={virtualizer.measureElement}
                  className={s.slot}
                  style={{ transform: `translateY(${item.start}px)` }}
                >
                  {'id' in row ? (
                    <SortableCard card={row} stage={stage} onOpen={onOpen} reducedMotion={reducedMotion} />
                  ) : (
                    <CardShell card={row.card} stage={stage} state="ghost" />
                  )}
                </div>
              );
            })}
          </div>
          {cards.length === 0 && <p className={s.emptyColumn}>No deals</p>}
        </div>
      </SortableContext>
    </section>
  );
});
