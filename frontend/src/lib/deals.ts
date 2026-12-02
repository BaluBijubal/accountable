/**
 * The few calculations the frontend repeats so the screen changes at once (PF2): expected
 * revenue, late deals, and what a drop does to the board. The server's answer then replaces them.
 */
import type { BoardFigures, Pipeline, PipelineCard, PipelineColumn, Stage } from '../api/types';
import { STAGE, isClosed, isOpen } from './stages';

/** Value times probability, rounded to the nearest dollar with halves rounding up. Matches the backend exactly. */
export function expectedRevenue(value: number, probability: number): number {
  return Math.floor((value * probability + 50) / 100);
}

/** An open deal whose close date is before today. A deal due today isn't late. Dates are "2026-12-01". */
export function isLate(stage: Stage, closeDate: string | null | undefined, todayISO: string): boolean {
  return isOpen(stage) && !!closeDate && closeDate < todayISO;
}

/** A column's count, value and expected revenue. Won and Lost have no expected revenue. */
export function columnFigures(stage: Stage, cards: PipelineCard[]): Omit<PipelineColumn, 'stage' | 'cards'> {
  let value = 0;
  let expected = 0;
  for (const card of cards) {
    value += card.value;
    expected += expectedRevenue(card.value, card.probability);
  }
  return { count: cards.length, value, expected: isOpen(stage) ? expected : null };
}

/** The board's figures: the open deals only. */
export function boardFigures(columns: PipelineColumn[]): BoardFigures {
  const open = columns.filter((c) => isOpen(c.stage));
  return {
    count: open.reduce((n, c) => n + c.count, 0),
    value: open.reduce((n, c) => n + c.value, 0),
    expected: open.reduce((n, c) => n + (c.expected ?? 0), 0),
  };
}

function rebuild(columns: PipelineColumn[]): Pipeline {
  const withFigures = columns.map((c) => ({ ...c, ...columnFigures(c.stage, c.cards) }));
  return { board: boardFigures(withFigures), columns: withFigures };
}

/** Where a card lands: just below `afterId`, or at the top when it's null. */
function insertAfter(cards: PipelineCard[], card: PipelineCard, afterId: number | null): PipelineCard[] {
  if (afterId === null) return [card, ...cards];
  const index = cards.findIndex((c) => c.id === afterId);
  if (index === -1) return [card, ...cards];
  return [...cards.slice(0, index + 1), card, ...cards.slice(index + 1)];
}

/**
 * A drop on the board, applied to the cached board at once. Moving to another column sets the
 * stage's usual probability, and Won or Lost sets today as the close date (ST1, ST2). A move
 * within a column only reorders it. Every column's and the board's figures follow.
 */
export function applyMove(
  pipeline: Pipeline,
  dealId: number,
  toStage: Stage,
  afterId: number | null,
  todayISO: string,
): Pipeline {
  const from = pipeline.columns.find((c) => c.cards.some((card) => card.id === dealId));
  if (!from) return pipeline;
  const card = from.cards.find((c) => c.id === dealId)!;
  let moved: PipelineCard = card;
  if (from.stage !== toStage) {
    const closeDate = isClosed(toStage) ? todayISO : card.close_date;
    moved = {
      ...card,
      probability: STAGE[toStage].probability,
      close_date: closeDate,
      is_late: isLate(toStage, closeDate, todayISO),
    };
  }
  const columns = pipeline.columns.map((column) => {
    let cards = column.cards.filter((c) => c.id !== dealId);
    if (column.stage === toStage) cards = insertAfter(cards, moved, afterId);
    return cards === column.cards ? column : { ...column, cards };
  });
  return rebuild(columns);
}

/** A new deal added at the top of its column, so the board's figures change at once. */
export function addCard(pipeline: Pipeline, card: PipelineCard, stage: Stage): Pipeline {
  return rebuild(pipeline.columns.map((c) => (c.stage === stage ? { ...c, cards: [card, ...c.cards] } : c)));
}

/** A deal edited or deleted elsewhere: its card changes or goes, and the figures follow. */
export function replaceCard(pipeline: Pipeline, dealId: number, card: PipelineCard | null, stage?: Stage): Pipeline {
  const columns = pipeline.columns.map((c) => {
    const had = c.cards.some((x) => x.id === dealId);
    if (!had && !(card && stage === c.stage)) return c;
    let cards = c.cards.filter((x) => x.id !== dealId);
    if (card && (stage ?? c.stage) === c.stage) {
      const index = c.cards.findIndex((x) => x.id === dealId);
      cards = index === -1 ? [card, ...cards] : [...cards.slice(0, index), card, ...cards.slice(index)];
    }
    return { ...c, cards };
  });
  return rebuild(columns);
}
