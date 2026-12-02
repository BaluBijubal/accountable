/**
 * A card's drag across the board (PL3, PL8): dnd-kit's handlers, the order to draw, and the words
 * a screen reader hears at each step.
 *
 * While a card is over another column it moves there in the drag's own order. On the drop,
 * `move` is called with the card above (`afterId`), and it updates the cached board at once,
 * figures included. The board keeps the dropped order until the cache has the move: the cache
 * takes it a moment after the drop, once any fetch in flight is cancelled, and in between the
 * board would show the old order for a frame or two, the lifted card would fly back to its old
 * place, and a card pressed straight away would be the wrong one. A failed move changes the cache
 * too, so the card then goes back where it was.
 */
import { useMemo, useRef, useState } from 'react';
import type { Announcements, DragEndEvent, DragOverEvent, DragStartEvent, UniqueIdentifier } from '@dnd-kit/core';
import { useMoveDeal } from '../../api/deals';
import type { Pipeline, PipelineCard, Stage } from '../../api/types';
import { STAGE } from '../../lib/stages';
import { dragOver, dropOf, isBelow, stageOf, startDrag, type Drag, type Order } from './boardOrder';
import type { Ghost } from './Column';

/** The dropped order, and the cached board it was dropped on. */
type Dropped = { order: Order; on: Pipeline | undefined };

/** The card being dragged, and the column it's in now. */
export type Lifted = { card: PipelineCard; stage: Stage };

export function useCardDrag(data: Pipeline | undefined, cards: Map<number, PipelineCard>, saved: Order) {
  const move = useMoveDeal();
  const [drag, setDrag] = useState<Drag | null>(null);
  // The drag as the handlers last left it. dnd-kit can call two handlers before the board draws
  // again, and the words for a drop or a cancel still need the drag once it has ended.
  const lastDrag = useRef<Drag | null>(null);
  const [dropped, setDropped] = useState<Dropped | null>(null);

  const updateDrag = (next: Drag | null) => {
    lastDrag.current = next;
    setDrag(next);
  };

  const handlers = {
    onDragStart: ({ active }: DragStartEvent) => updateDrag(startDrag(saved, Number(active.id))),
    onDragOver: ({ active, over }: DragOverEvent) => {
      const next = lastDrag.current && over ? dragOver(lastDrag.current, over.id, isBelow(active, over)) : null;
      if (next) updateDrag(next);
    },
    onDragEnd: ({ over }: DragEndEvent) => {
      setDrag(null);
      const drop = lastDrag.current && over ? dropOf(lastDrag.current, over.id) : null;
      if (!drop) return;
      setDropped({ order: drop.order, on: data });
      move.mutate({ id: drop.id, stage: drop.stage, afterId: drop.afterId, from: drop.from });
    },
    onDragCancel: () => setDrag(null),
  };

  // Each reads the drag only when dnd-kit announces a step.
  const announcements = useMemo<Announcements>(() => {
    const name = (id: UniqueIdentifier) => cards.get(Number(id))?.name ?? 'the deal';
    return {
      onDragStart: ({ active }) => pickedUp(name(active.id)),
      onDragOver: ({ active }) => isNow(name(active.id), lastDrag.current),
      onDragEnd: ({ active }) => droppedIn(name(active.id), lastDrag.current),
      onDragCancel: ({ active }) => putBack(name(active.id), lastDrag.current),
    };
  }, [cards]);

  const { lifted, ghost } = useLifted(drag, cards);
  const order = drag?.order ?? (dropped && dropped.on === data ? dropped.order : saved);
  return { drag, order, lifted, ghost, handlers, announcements };
}

/** The card being dragged, and its faded copy in its old column while it's over another one. */
function useLifted(drag: Drag | null, cards: Map<number, PipelineCard>) {
  const card = drag ? cards.get(drag.id) : undefined;
  const stage = drag && stageOf(drag.order, drag.id);
  const lifted: Lifted | null = card && stage ? { card, stage } : null;
  // A new copy only when the card leaves its column or comes back, so the column's memo holds while it moves.
  const away = !!drag && !!stage && stage !== drag.from;
  const fromIndex = drag?.fromIndex ?? -1;
  const ghost = useMemo<Ghost | null>(
    () => (away && card ? { card, index: fromIndex } : null),
    [away, card, fromIndex],
  );
  return { lifted, ghost };
}

// The words for each step, in plain English (PL8). `drag` is the drag as the handlers last left it.

const pickedUp = (name: string) =>
  `Picked up ${name}. Use the arrow keys to move it, Space to drop it, or Escape to cancel.`;

function isNow(name: string, drag: Drag | null) {
  const stage = drag && stageOf(drag.order, drag.id);
  if (!drag || !stage) return undefined;
  const list = drag.order[stage];
  return `${name} is in ${STAGE[stage].name}, position ${list.indexOf(drag.id) + 1} of ${list.length}.`;
}

function droppedIn(name: string, drag: Drag | null) {
  const stage = drag && stageOf(drag.order, drag.id);
  return `Dropped ${name}${stage ? ` in ${STAGE[stage].name}` : ''}.`;
}

function putBack(name: string, drag: Drag | null) {
  return `Put ${name} back${drag ? ` in ${STAGE[drag.from].name}` : ''}.`;
}
