import { describe, expect, it } from 'vitest';
import type { Pipeline, PipelineCard, PipelineColumn, Stage } from '../api/types';
import { addCard, applyMove, boardFigures, columnFigures, expectedRevenue, isLate, replaceCard } from './deals';
import { STAGES } from './stages';

const TODAY = '2026-12-01';

describe('expected revenue', () => {
  it('rounds to the nearest dollar with halves up, as the backend does', () => {
    expect(expectedRevenue(12_345, 25)).toBe(3_086);
    expect(expectedRevenue(2, 25)).toBe(1);
    expect(expectedRevenue(1, 50)).toBe(1);
    expect(expectedRevenue(1, 49)).toBe(0);
    expect(expectedRevenue(0, 75)).toBe(0);
    expect(expectedRevenue(1_000_000_000, 100)).toBe(1_000_000_000);
  });

  it("adds each deal's own rounding", () => {
    const cards = [card(1, 2, 25), card(2, 2, 25), card(3, 2, 25)];
    expect(columnFigures('new', cards).expected).toBe(3);
  });
});

describe('late deals', () => {
  it('is an open deal whose close date is before today', () => {
    expect(isLate('proposal', '2026-11-30', TODAY)).toBe(true);
    expect(isLate('proposal', TODAY, TODAY)).toBe(false);
    expect(isLate('proposal', null, TODAY)).toBe(false);
    expect(isLate('won', '2026-11-30', TODAY)).toBe(false);
    expect(isLate('lost', '2026-11-30', TODAY)).toBe(false);
  });
});

function card(id: number, value = 10_000, probability = 50, close_date: string | null = '2027-01-15'): PipelineCard {
  return { id, name: `Deal ${id}`, organization: null, value, probability, close_date, is_late: false };
}

function board(cards: Partial<Record<Stage, PipelineCard[]>>): Pipeline {
  const columns: PipelineColumn[] = STAGES.map((stage) => {
    const list = cards[stage] ?? [];
    return { stage, cards: list, ...columnFigures(stage, list) };
  });
  return { board: boardFigures(columns), columns };
}

const ids = (p: Pipeline, stage: Stage) => p.columns.find((c) => c.stage === stage)!.cards.map((c) => c.id);
const col = (p: Pipeline, stage: Stage) => p.columns.find((c) => c.stage === stage)!;

describe('moving between columns', () => {
  const start = board({
    proposal: [card(1, 72_000, 60, '2026-12-18'), card(2, 26_000, 50, '2026-11-20')],
    negotiation: [card(3, 96_000, 75)],
    won: [card(4, 18_500, 100, '2026-11-26')],
  });

  it("sets the stage's probability and moves the figures", () => {
    const after = applyMove(start, 1, 'negotiation', 3, TODAY);
    expect(ids(after, 'proposal')).toEqual([2]);
    expect(ids(after, 'negotiation')).toEqual([3, 1]);
    const moved = col(after, 'negotiation').cards[1];
    expect(moved.probability).toBe(75);
    expect(moved.close_date).toBe('2026-12-18');
    expect(col(after, 'proposal')).toMatchObject({ count: 1, value: 26_000, expected: 13_000 });
    expect(col(after, 'negotiation')).toMatchObject({ count: 2, value: 168_000, expected: 72_000 + 54_000 });
    expect(after.board).toEqual({ count: 3, value: 194_000, expected: 13_000 + 72_000 + 54_000 });
  });

  it('sets today as the close date for Won and Lost', () => {
    const won = applyMove(start, 2, 'won', null, TODAY);
    const card = col(won, 'won').cards[0];
    expect(card).toMatchObject({ id: 2, probability: 100, close_date: TODAY, is_late: false });
    const lost = applyMove(start, 3, 'lost', null, TODAY);
    expect(col(lost, 'lost').cards[0]).toMatchObject({ probability: 0, close_date: TODAY });
  });

  it('marks a late card when it moves into an open column', () => {
    const later = board({ won: [card(9, 1_000, 100, '2026-11-02')] });
    const reopened = applyMove(later, 9, 'proposal', null, TODAY);
    expect(col(reopened, 'proposal').cards[0]).toMatchObject({
      probability: 50,
      close_date: '2026-11-02',
      is_late: true,
    });
  });
});

describe('moving within a column', () => {
  const start = board({ proposal: [card(1, 1_000), card(2, 2_000), card(3, 3_000)] });

  it('reorders the cards and leaves the figures as they were', () => {
    const down = applyMove(start, 1, 'proposal', 3, TODAY);
    expect(ids(down, 'proposal')).toEqual([2, 3, 1]);
    expect(col(down, 'proposal')).toMatchObject({ count: 3, value: 6_000, expected: col(start, 'proposal').expected });
    expect(down.board).toEqual(start.board);
    const kept = col(down, 'proposal').cards.find((c) => c.id === 1)!;
    expect(kept.probability).toBe(50);
  });

  it('moves a card to the middle', () => {
    expect(ids(applyMove(start, 3, 'proposal', 1, TODAY), 'proposal')).toEqual([1, 3, 2]);
  });
});

describe('the top and Won', () => {
  const start = board({ negotiation: [card(1, 40_000, 75), card(2, 10_000, 75)], won: [card(5, 5_000, 100)] });

  it('puts the card at the top when there is no card above', () => {
    expect(ids(applyMove(start, 2, 'negotiation', null, TODAY), 'negotiation')).toEqual([2, 1]);
    expect(ids(applyMove(start, 1, 'won', null, TODAY), 'won')).toEqual([1, 5]);
  });

  it("takes a won deal's expected revenue off the board", () => {
    const after = applyMove(start, 1, 'won', null, TODAY);
    expect(after.board).toEqual({ count: 1, value: 10_000, expected: 7_500 });
    expect(col(after, 'won')).toMatchObject({ count: 2, value: 45_000, expected: null });
  });
});

describe('adding a card', () => {
  it('goes to the top of its column and the figures follow', () => {
    const start = board({ new: [card(1, 10_000, 10)] });
    const after = addCard(start, card(-1, 5_000, 10), 'new');
    expect(ids(after, 'new')).toEqual([-1, 1]);
    expect(after.board).toEqual({ count: 2, value: 15_000, expected: 1_500 });
  });
});

describe('a drop that changes nothing', () => {
  const start = board({ proposal: [card(1), card(2)] });

  it('leaves the board as it was for a card that is not on it', () => {
    expect(applyMove(start, 99, 'won', null, TODAY)).toBe(start);
  });

  it('puts the card at the top when the card it was dropped below has gone', () => {
    expect(ids(applyMove(start, 2, 'proposal', 99, TODAY), 'proposal')).toEqual([2, 1]);
  });
});

describe('replacing a card', () => {
  const start = board({
    proposal: [card(1, 1_000), card(2, 2_000), card(3, 3_000)],
    negotiation: [card(4, 4_000, 75)],
  });

  it('changes a card in place when the deal stays in its column', () => {
    const after = replaceCard(start, 2, card(2, 5_000), 'proposal');
    expect(ids(after, 'proposal')).toEqual([1, 2, 3]);
    expect(col(after, 'proposal')).toMatchObject({ count: 3, value: 9_000 });
    expect(col(after, 'negotiation')).toEqual(col(start, 'negotiation'));
  });

  it('keeps the card in its column when no stage is given', () => {
    const after = replaceCard(start, 3, card(3, 6_000));
    expect(ids(after, 'proposal')).toEqual([1, 2, 3]);
    expect(col(after, 'proposal').value).toBe(9_000);
  });

  it('moves the card to the top of the column for its new stage', () => {
    const after = replaceCard(start, 1, card(1, 1_000, 75), 'negotiation');
    expect(ids(after, 'proposal')).toEqual([2, 3]);
    expect(ids(after, 'negotiation')).toEqual([1, 4]);
    expect(after.board).toMatchObject({ count: 4, value: 10_000 });
  });

  it('takes the card off the board when there is no card to show', () => {
    const after = replaceCard(start, 4, null);
    expect(ids(after, 'negotiation')).toEqual([]);
    expect(after.board).toEqual({ count: 3, value: 6_000, expected: 3_000 });
  });
});
