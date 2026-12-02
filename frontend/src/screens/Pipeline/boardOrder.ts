/**
 * The board's order: each column's card ids, top to bottom. A drag works on this order, and the
 * drop position is worked out from it, not from the cards drawn, since a column draws only the
 * cards in view.
 */
import type { Active, Over, UniqueIdentifier } from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';
import type { Pipeline, PipelineCard, Stage } from '../../api/types';
import { STAGES } from '../../lib/stages';

export type Order = Record<Stage, number[]>;

/** A card being dragged: where it started, and the board's order as it is now. */
export type Drag = { id: number; from: Stage; fromIndex: number; order: Order };

/** A dropped card: its new column and the card above it (null at the top), and the order after. */
export type Drop = { id: number; stage: Stage; afterId: number | null; from: Stage; order: Order };

/** Every card by id, and each column's order as the cached board has it. */
export function readBoard(data: Pipeline | undefined): { cards: Map<number, PipelineCard>; saved: Order } {
  const cards = new Map<number, PipelineCard>();
  const saved = {} as Order;
  for (const column of data?.columns ?? []) {
    saved[column.stage] = column.cards.map((card) => {
      cards.set(card.id, card);
      return card.id;
    });
  }
  for (const stage of STAGES) saved[stage] ??= [];
  return { cards, saved };
}

/** The droppable id of a column itself, so an empty column can be dropped into. Cards use their own ids. */
export const columnDropId = (stage: Stage) => `column-${stage}`;

/** The stage of a column's droppable id, or null for a card's id. */
export function columnStage(id: UniqueIdentifier): Stage | null {
  return typeof id === 'string' && id.startsWith('column-') ? (id.slice(7) as Stage) : null;
}

export function stageOf(order: Order, id: number): Stage | null {
  return STAGES.find((stage) => order[stage].includes(id)) ?? null;
}

/** A drag of the card `id`, starting from `order`. Null for a card that isn't in it. */
export function startDrag(order: Order, id: number): Drag | null {
  const from = stageOf(order, id);
  return from ? { id, from, fromIndex: order[from].indexOf(id), order } : null;
}

/** Is the dragged card's top below the middle of what it's over? */
export function isBelow(active: Active, over: Over): boolean {
  const dragged = active.rect.current.translated;
  return !!dragged && dragged.top > over.rect.top + over.rect.height / 2;
}

/**
 * Over another column, the card moves there now: above the card it's over, below it when
 * `below`, or at the bottom when it's over the column itself. Null when it stays where it is.
 */
export function dragOver(drag: Drag, overId: UniqueIdentifier, below: boolean): Drag | null {
  const from = stageOf(drag.order, drag.id);
  const overColumn = columnStage(overId);
  const to = overColumn ?? stageOf(drag.order, Number(overId));
  if (!from || !to || from === to) return null;
  const target = drag.order[to];
  const overIndex = overColumn ? -1 : target.indexOf(Number(overId));
  const at = overIndex < 0 ? target.length : overIndex + (below ? 1 : 0);
  const order: Order = {
    ...drag.order,
    [from]: drag.order[from].filter((id) => id !== drag.id),
    [to]: [...target.slice(0, at), drag.id, ...target.slice(at)],
  };
  return { ...drag, order };
}

/** The card's column with the card in the place of the card it was dropped on, if that's in the same column. */
function placeDropped(list: number[], id: number, overId: UniqueIdentifier): number[] {
  const overCard = columnStage(overId) ? null : Number(overId);
  if (overCard === null || overCard === id || !list.includes(overCard)) return list;
  return arrayMove(list, list.indexOf(id), list.indexOf(overCard));
}

/** Where the card lands when it's dropped over `overId`. Null when it ends where it started. */
export function dropOf(drag: Drag, overId: UniqueIdentifier): Drop | null {
  const stage = stageOf(drag.order, drag.id);
  if (!stage) return null;
  const list = placeDropped(drag.order[stage], drag.id, overId);
  const index = list.indexOf(drag.id);
  if (stage === drag.from && index === drag.fromIndex) return null;
  // The card above, skipping any that exist only on screen until the server replies.
  const afterId = list.slice(0, index).findLast((id) => id > 0) ?? null;
  return { id: drag.id, stage, afterId, from: drag.from, order: { ...drag.order, [stage]: list } };
}
