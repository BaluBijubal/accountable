/**
 * The board (PL1 to PL8). Cards are dragged with dnd-kit: a sortable list per column, the
 * keyboard sensor, and a lifted copy in a DragOverlay. While a card is over another column it
 * moves there in the page's own state. On the drop, `after_id` is the card above, or empty at the
 * top; `applyMove()` updates the cached board at once, figures included, and then `move` is called.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { Plus } from 'lucide-react';
import { useMoveDeal } from '../../api/deals';
import { usePipeline } from '../../api/pipeline';
import type { PipelineCard, Stage } from '../../api/types';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { DealForm } from '../../forms/DealForm';
import { count, money } from '../../lib/format';
import { STAGE, STAGES } from '../../lib/stages';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { Column, type Ghost } from './Column';
import { CardShell } from './DealCard';
import s from './Pipeline.module.css';

type Items = Record<Stage, number[]>;
type Drag = { id: number; from: Stage; fromIndex: number; items: Items };

const columnId = (id: UniqueIdentifier) => (typeof id === 'string' && id.startsWith('column-') ? (id.slice(7) as Stage) : null);

function stageOf(items: Items, id: number): Stage | null {
  return STAGES.find((stage) => items[stage].includes(id)) ?? null;
}

export function Pipeline() {
  const pipeline = usePipeline();
  const move = useMoveDeal();
  const navigate = useNavigate();
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [drag, setDrag] = useState<Drag | null>(null);
  const [adding, setAdding] = useState<Stage | null>(null);
  const dragRef = useRef<Drag | null>(null);
  dragRef.current = drag;

  const sensors = useSensors(
    // A small movement starts a drag, so a click still opens the deal.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    // Space picks a card up, the arrow keys move it, Space drops it (PL8). Enter opens the deal instead.
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
    }),
  );

  // Every card by id, and the server's (or cache's) order of each column.
  const { cards, saved } = useMemo(() => {
    const cards = new Map<number, PipelineCard>();
    const saved = {} as Items;
    for (const column of pipeline.data?.columns ?? []) {
      saved[column.stage] = column.cards.map((card) => {
        cards.set(card.id, card);
        return card.id;
      });
    }
    for (const stage of STAGES) saved[stage] ??= [];
    return { cards, saved };
  }, [pipeline.data]);

  // A drop keeps its order on screen until the cached board has the move. The cache changes a
  // moment after the drop, once any fetch in flight is cancelled; in between, the board would show
  // the old order for a frame or two, the lifted card would fly back to its old place, and a card
  // pressed straight away would be the wrong one. A failed move changes the cache too, so the
  // card then goes back where it was.
  const [dropped, setDropped] = useState<{ items: Items; on: typeof pipeline.data } | null>(null);
  const items = drag?.items ?? (dropped && dropped.on === pipeline.data ? dropped.items : saved);

  // A column's cards keep the same array while its order hasn't changed, so its memo holds.
  const cache = useRef(new WeakMap<number[], PipelineCard[]>());
  const cardsOf = (ids: number[]) => {
    let list = cache.current.get(ids);
    if (!list) {
      list = ids.map((id) => cards.get(id)).filter((c): c is PipelineCard => !!c);
      cache.current.set(ids, list);
    }
    return list;
  };
  const lastCards = useRef(cards);
  if (lastCards.current !== cards) {
    lastCards.current = cards;
    cache.current = new WeakMap();
  }

  const onOpen = useCallback((id: number) => navigate(`/deals/${id}`), [navigate]);
  const onAdd = useCallback((stage: Stage) => setAdding(stage), []);

  // The grabbing hand while a card is dragged, wherever the pointer is (the lifted copy doesn't take it).
  const dragging = drag !== null;
  useEffect(() => {
    if (!dragging) return;
    document.body.classList.add('dragging-card');
    return () => document.body.classList.remove('dragging-card');
  }, [dragging]);

  const onDragStart = ({ active }: DragStartEvent) => {
    const id = Number(active.id);
    const from = stageOf(saved, id);
    if (!from) return;
    setDrag({ id, from, fromIndex: saved[from].indexOf(id), items: saved });
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    const current = dragRef.current;
    if (!current || !over) return;
    const id = Number(active.id);
    const from = stageOf(current.items, id);
    const to = columnId(over.id) ?? stageOf(current.items, Number(over.id));
    if (!from || !to || from === to) return;
    // Over another column: the card moves there now, where it's hovering.
    const target = current.items[to];
    const overIndex = columnId(over.id) ? target.length : target.indexOf(Number(over.id));
    const below =
      over.rect && active.rect.current.translated ? active.rect.current.translated.top > over.rect.top + over.rect.height / 2 : false;
    const at = overIndex < 0 ? target.length : overIndex + (below && !columnId(over.id) ? 1 : 0);
    const next: Items = {
      ...current.items,
      [from]: current.items[from].filter((x) => x !== id),
      [to]: [...target.slice(0, at), id, ...target.slice(at)],
    };
    setDrag({ ...current, items: next });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const current = dragRef.current;
    setDrag(null);
    if (!current || !over) return;
    const id = Number(active.id);
    const stage = stageOf(current.items, id);
    if (!stage) return;
    let list = current.items[stage];
    const overId = columnId(over.id) ? null : Number(over.id);
    if (overId !== null && overId !== id && list.includes(overId)) list = arrayMove(list, list.indexOf(id), list.indexOf(overId));
    const index = list.indexOf(id);
    if (stage === current.from && index === current.fromIndex) return;
    setDropped({ items: { ...current.items, [stage]: list }, on: pipeline.data });
    // The card above, skipping any that exist only on screen until the server replies.
    const above = list.slice(0, index).filter((x) => x > 0);
    move.mutate({ id, stage, afterId: above.length ? above[above.length - 1] : null, from: current.from });
  };

  const name = (id: UniqueIdentifier) => cards.get(Number(id))?.name ?? 'the deal';
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${name(active.id)}. Use the arrow keys to move it, Space to drop it, or Escape to cancel.`,
    onDragOver: ({ active }) => {
      const current = dragRef.current;
      if (!current) return undefined;
      const stage = stageOf(current.items, Number(active.id));
      if (!stage) return undefined;
      const list = current.items[stage];
      return `${name(active.id)} is in ${STAGE[stage].name}, position ${list.indexOf(Number(active.id)) + 1} of ${list.length}.`;
    },
    onDragEnd: ({ active }) => {
      const stage = dragRef.current ? stageOf(dragRef.current.items, Number(active.id)) : null;
      return `Dropped ${name(active.id)}${stage ? ` in ${STAGE[stage].name}` : ''}.`;
    },
    onDragCancel: ({ active }) => {
      const from = dragRef.current?.from;
      return `Put ${name(active.id)} back${from ? ` in ${STAGE[from].name}` : ''}.`;
    },
  };

  const board = pipeline.data?.board;
  const active = drag ? cards.get(drag.id) : undefined;
  const activeStage = drag ? stageOf(drag.items, drag.id) : null;
  // Over another column, the card leaves a faded copy in its old place.
  const away = !!drag && !!activeStage && activeStage !== drag.from;
  // A new copy only when the card leaves or comes back, so the column's memo holds while it moves.
  const fromIndex = drag?.fromIndex ?? -1;
  const ghost = useMemo<Ghost | null>(() => (away && active ? { card: active, index: fromIndex } : null), [away, active, fromIndex]);

  return (
    <div className={s.page}>
      <header className={s.head}>
        <h1 className={s.title}>Pipeline</h1>
        <dl className={s.boardFigures}>
          <div>
            <dt>Open deals</dt>
            <dd>{board ? count(board.count) : '–'}</dd>
          </div>
          <div>
            <dt>Open pipeline</dt>
            <dd>{board ? money(board.value) : '–'}</dd>
          </div>
          <div>
            <dt>Expected revenue</dt>
            <dd>{board ? money(board.expected) : '–'}</dd>
          </div>
        </dl>
        <Button variant="primary" icon={<Plus size={16} aria-hidden="true" />} onClick={() => setAdding('new')} className={s.add}>
          Add deal
        </Button>
      </header>

      {pipeline.isError && !pipeline.data ? (
        <EmptyState title="Couldn't load the pipeline" body="Check that Accountable is still running, then refresh the page." />
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={onDragStart}
          onDragOver={onDragOver}
          onDragEnd={onDragEnd}
          onDragCancel={() => setDrag(null)}
          accessibility={{
            announcements,
            screenReaderInstructions: {
              draggable:
                'To move a deal, press Space to pick it up. Use the arrow keys to move it within its column or to another column, then press Space to drop it, or Escape to cancel. Press Enter to open the deal.',
            },
          }}
        >
          <div className={s.board}>
            {STAGES.map((stage) => (
              <Column
                key={stage}
                stage={stage}
                cards={cardsOf(items[stage])}
                figures={pipeline.data?.columns.find((c) => c.stage === stage)}
                onAdd={onAdd}
                onOpen={onOpen}
                reducedMotion={reducedMotion}
                activeId={drag && items[stage].includes(drag.id) ? drag.id : null}
                ghost={drag && stage === drag.from ? ghost : null}
              />
            ))}
          </div>
          <DragOverlay className={s.overlay} dropAnimation={reducedMotion ? null : { duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }}>
            {active && activeStage ? (
              // dnd-kit measures this plain box, not the tilted card inside it. A tilted box measures
              // wider, and the arrow keys would then take the card below for one to the right.
              <div>
                <CardShell card={active} stage={activeStage} state="lifted" />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

      <DealForm open={adding !== null} onOpenChange={(open) => !open && setAdding(null)} stage={adding ?? 'new'} />
    </div>
  );
}
