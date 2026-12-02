import type { Active, ClientRect, Over } from '@dnd-kit/core';
import { describe, expect, it } from 'vitest';
import type { Pipeline, PipelineCard } from '../../api/types';
import { columnDropId, columnStage, dragOver, dropOf, isBelow, readBoard, startDrag, type Order } from './boardOrder';

const order = (columns: Partial<Order>): Order => ({
  new: [],
  qualified: [],
  proposal: [],
  negotiation: [],
  won: [],
  lost: [],
  ...columns,
});

const card = (id: number): PipelineCard => ({
  id,
  name: `Deal ${id}`,
  organization: null,
  value: 1_000,
  probability: 10,
  close_date: null,
  is_late: false,
});

describe('reading the board', () => {
  it('gives every card by id, and each column in the order the server sent', () => {
    const data = {
      board: { count: 3, value: 3_000, expected: 300 },
      columns: [
        { stage: 'new', count: 2, value: 2_000, expected: 200, cards: [card(2), card(1)] },
        { stage: 'won', count: 1, value: 1_000, expected: null, cards: [card(3)] },
      ],
    } as Pipeline;
    const { cards, saved } = readBoard(data);
    expect(saved).toEqual(order({ new: [2, 1], won: [3] }));
    expect([...cards.keys()].sort()).toEqual([1, 2, 3]);
    expect(cards.get(3)?.name).toBe('Deal 3');
  });

  it('has six empty columns before the board has loaded', () => {
    const { cards, saved } = readBoard(undefined);
    expect(saved).toEqual(order({}));
    expect(cards.size).toBe(0);
  });
});

describe('the droppable ids', () => {
  it("tells a column's own id from a card's", () => {
    expect(columnStage(columnDropId('won'))).toBe('won');
    expect(columnStage(7)).toBeNull();
    expect(columnStage('7')).toBeNull();
  });
});

describe('starting a drag', () => {
  it('notes the column and place the card starts from', () => {
    const board = order({ new: [1, 2], qualified: [3] });
    expect(startDrag(board, 2)).toEqual({ id: 2, from: 'new', fromIndex: 1, order: board });
  });

  it("doesn't start for a card that isn't on the board", () => {
    expect(startDrag(order({ new: [1] }), 9)).toBeNull();
  });
});

const rect = (top: number, height = 100): ClientRect => ({
  top,
  height,
  left: 0,
  width: 100,
  right: 100,
  bottom: top + height,
});
const active = (translated: ClientRect | null) => ({ rect: { current: { initial: null, translated } } }) as Active;
const over = (top: number) => ({ rect: rect(top) }) as Over;

describe('is the dragged card below the middle of what it is over?', () => {
  it('compares its top with the middle', () => {
    expect(isBelow(active(rect(160)), over(100))).toBe(true);
    expect(isBelow(active(rect(140)), over(100))).toBe(false);
  });

  it('says no before the card has moved', () => {
    expect(isBelow(active(null), over(100))).toBe(false);
  });
});

describe('dragging over another column', () => {
  const drag = startDrag(order({ new: [1, 2], qualified: [3, 4] }), 1)!;

  it('puts the card above the card it is over', () => {
    expect(dragOver(drag, 4, false)?.order).toEqual(order({ new: [2], qualified: [3, 1, 4] }));
  });

  it('puts the card below it when the card is over its lower half', () => {
    expect(dragOver(drag, 4, true)?.order).toEqual(order({ new: [2], qualified: [3, 4, 1] }));
  });

  it('puts the card at the bottom when it is over the column itself', () => {
    expect(dragOver(drag, columnDropId('qualified'), true)?.order).toEqual(order({ new: [2], qualified: [3, 4, 1] }));
    expect(dragOver(drag, columnDropId('won'), false)?.order).toEqual(order({ new: [2], qualified: [3, 4], won: [1] }));
  });

  it('keeps where the card started', () => {
    expect(dragOver(drag, 3, false)).toMatchObject({ id: 1, from: 'new', fromIndex: 0 });
  });

  it('changes nothing over its own column, or over something not on the board', () => {
    expect(dragOver(drag, 2, true)).toBeNull();
    expect(dragOver(drag, columnDropId('new'), false)).toBeNull();
    expect(dragOver(drag, 99, false)).toBeNull();
  });
});

describe('the drop', () => {
  it('takes the place of the card it is dropped on, with the card above as afterId', () => {
    const drag = startDrag(order({ new: [1, 2, 3] }), 1)!;
    expect(dropOf(drag, 3)).toEqual({ id: 1, stage: 'new', afterId: 3, from: 'new', order: order({ new: [2, 3, 1] }) });
    expect(dropOf(startDrag(order({ new: [1, 2, 3] }), 3)!, 1)).toMatchObject({
      order: order({ new: [3, 1, 2] }),
      afterId: null,
    });
  });

  it('stays where the drag put it in another column', () => {
    const drag = dragOver(startDrag(order({ new: [1], qualified: [3, 4] }), 1)!, 4, false)!;
    expect(dropOf(drag, 1)).toEqual({
      id: 1,
      stage: 'qualified',
      afterId: 3,
      from: 'new',
      order: order({ qualified: [3, 1, 4] }),
    });
    expect(dropOf(drag, columnDropId('qualified'))).toMatchObject({ stage: 'qualified', afterId: 3 });
  });

  it('skips cards that exist only on screen when it names the card above', () => {
    const drag = dragOver(startDrag(order({ new: [1], won: [5, -2] }), 1)!, -2, true)!;
    expect(dropOf(drag, 1)).toMatchObject({ stage: 'won', afterId: 5, order: order({ won: [5, -2, 1] }) });
  });

  it('is nothing when the card ends where it started', () => {
    const drag = startDrag(order({ new: [1, 2] }), 2)!;
    expect(dropOf(drag, 2)).toBeNull();
    expect(dropOf(drag, columnDropId('new'))).toBeNull();
    expect(dropOf(drag, 99)).toBeNull();
  });

  it('is nothing for a card no longer on the board', () => {
    expect(dropOf({ id: 9, from: 'new', fromIndex: 0, order: order({ new: [1] }) }, 1)).toBeNull();
  });
});
