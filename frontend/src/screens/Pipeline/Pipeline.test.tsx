import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Pipeline as Board, PipelineCard, PipelineColumn, Stage, StageChanges } from '../../api/types';
import { Messages } from '../../components/Messages';
import { applyMove } from '../../lib/deals';
import { todayISO } from '../../lib/format';
import { STAGES } from '../../lib/stages';
import { fakeApi, reply, type FakeRequest } from '../../test/fakeApi';
import { renderWithApp } from '../../test/render';
import { Pipeline } from './Pipeline';

// jsdom has no layout. dnd-kit works out where the arrow keys take a card from the boxes of the
// columns and cards, and each column draws only the cards in its box, so the board gets one:
// columns 200px apart, 400px tall, with 120px cards 10px apart.
const COLUMN_WIDTH = 200;
const CARD_HEIGHT = 120;
const CARD_STEP = 130;
const TOP = 100;
const VIEW = 400;

function box(left: number, top: number, width: number, height: number): DOMRect {
  return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) };
}

function layout(el: Element): DOMRect {
  // dnd-kit places the lifted copy over the card it lifts, in a fixed box.
  const lifted = el.closest<HTMLElement>('[style*="position: fixed"]');
  if (lifted) {
    const { left, top, width, height } = lifted.style;
    return box(parseFloat(left), parseFloat(top), parseFloat(width), parseFloat(height));
  }
  const cards = el.closest<HTMLElement>('[data-stage]');
  if (!cards) return box(0, 0, 0, 0);
  const left = STAGES.indexOf(cards.dataset.stage as Stage) * COLUMN_WIDTH;
  if (el === cards) return box(left, TOP, COLUMN_WIDTH - 20, VIEW);
  const row = el.closest<HTMLElement>('[data-index]');
  if (!row) return box(0, 0, 0, 0);
  return box(left, TOP + Number(row.dataset.index) * CARD_STEP - cards.scrollTop, COLUMN_WIDTH - 20, CARD_HEIGHT);
}

const real = {
  rect: Element.prototype.getBoundingClientRect,
  clientHeight: Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight')!,
  offsetHeight: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')!,
};

beforeEach(() => {
  Element.prototype.getBoundingClientRect = function (this: Element) {
    return layout(this);
  };
  Object.defineProperty(Element.prototype, 'clientHeight', {
    configurable: true,
    get(this: Element) {
      return this.matches('[data-stage]') ? VIEW : real.clientHeight.get!.call(this);
    },
  });
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
    configurable: true,
    get(this: HTMLElement) {
      return this.matches('[data-index]') ? CARD_HEIGHT : real.offsetHeight.get!.call(this);
    },
  });
});

afterEach(() => {
  Element.prototype.getBoundingClientRect = real.rect;
  Object.defineProperty(Element.prototype, 'clientHeight', real.clientHeight);
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', real.offsetHeight);
  vi.restoreAllMocks();
});

// ------------------------------------------------------------------ the data

function deal(id: number, name: string, extra: Partial<PipelineCard> = {}): PipelineCard {
  return {
    id,
    name,
    organization: { id: 1, name: 'Brightwater Clinics' },
    value: 10_000,
    probability: 10,
    close_date: '2027-01-15',
    is_late: false,
    ...extra,
  };
}

function column(stage: Stage, cards: PipelineCard[], figures: Omit<PipelineColumn, 'stage' | 'cards'>): PipelineColumn {
  return { stage, cards, ...figures };
}

/** A small board, with the figures the server would send. */
function sampleBoard(): Board {
  return {
    board: { count: 4, value: 40_000, expected: 12_000 },
    columns: [
      column('new', [deal(1, 'Alpha'), deal(2, 'Beta')], { count: 2, value: 20_000, expected: 2_000 }),
      column('qualified', [deal(3, 'Gamma', { probability: 25 })], { count: 1, value: 10_000, expected: 2_500 }),
      column('proposal', [], { count: 0, value: 0, expected: 0 }),
      column('negotiation', [deal(4, 'Delta', { probability: 75 })], { count: 1, value: 10_000, expected: 7_500 }),
      column('won', [], { count: 0, value: 0, expected: null }),
      column('lost', [], { count: 0, value: 0, expected: null }),
    ],
  };
}

function withCards(stage: Stage, cards: PipelineCard[]): Board {
  const board = sampleBoard();
  board.columns = board.columns.map((c) => (c.stage === stage ? { ...c, cards } : c));
  return board;
}

const changed = (from: Stage, to: Stage, probability: number): StageChanges => ({
  stage_changed: from !== to,
  from_stage: from,
  to_stage: to,
  probability: from !== to ? probability : null,
  close_date_set: null,
  became_customer: null,
});

/**
 * The backend, as far as the board needs it: the board, and a move of `id` that changes it as
 * the server would and says what changed. Returns the requests made.
 */
function serve(board: Board, id = 1, changes?: StageChanges | ReturnType<typeof reply>) {
  let saved = board;
  return fakeApi({
    'GET /api/pipeline': () => saved,
    [`POST /api/deals/${id}/move`]: (request: FakeRequest) => {
      if (changes && !('stage_changed' in changes)) return changes;
      const { stage, after_id } = request.body as { stage: Stage; after_id: number | null };
      saved = applyMove(saved, id, stage, after_id, todayISO());
      return { deal: { id, stage }, changes: changes ?? changed('new', stage, 25) };
    },
  });
}

async function showBoard() {
  const user = userEvent.setup({ delay: null });
  const app = renderWithApp(
    <>
      <Pipeline />
      <Messages />
    </>,
    '/pipeline',
  );
  await waitFor(() => expect(document.querySelector('[data-deal-id]')).not.toBeNull());
  return { user, ...app };
}

// ------------------------------------------------------------------ what's on screen

const region = (name: string) => screen.getByRole('region', { name });
const headingOf = (name: string) => region(name).querySelector('header')!;
/** The deals in a column, top to bottom: its cards, not the faded copy of one dragged away. */
const namesIn = (name: string) =>
  Array.from(region(name).querySelectorAll('[data-deal-id]')).map((c) => c.firstElementChild!.textContent);
const cardNamed = (name: string) =>
  screen
    .getAllByText(name, { exact: true })
    .map((n) => n.closest<HTMLElement>('[data-deal-id]'))
    .find(Boolean)!;
const figure = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling!.textContent;
/** What a screen reader last heard from the board. */
const announced = () =>
  screen.getAllByRole('status').find((el) => el.getAttribute('aria-live') === 'assertive')?.textContent;
const moves = (requests: FakeRequest[]) => requests.filter((r) => r.method === 'POST');
/** Waits until the board has been fetched again, as it is once a move has settled. */
const refetched = (requests: FakeRequest[]) =>
  waitFor(() => expect(requests.filter((r) => r.method === 'GET')).toHaveLength(2));

async function pickUp(user: ReturnType<typeof userEvent.setup>, name: string, stage: string) {
  cardNamed(name).focus();
  await user.keyboard('[Space]');
  await waitFor(() => expect(announced()).toMatch(`${name} is in ${stage}, position`));
}

async function press(user: ReturnType<typeof userEvent.setup>, key: string, heard: string) {
  await user.keyboard(`[${key}]`);
  await waitFor(() => expect(announced()).toBe(heard));
}

// ------------------------------------------------------------------ the tests

describe('the board (PL1, PL2, PL5)', () => {
  it("shows the board's figures once it has loaded, and a dash for each until then", async () => {
    serve(sampleBoard());
    renderWithApp(<Pipeline />);
    expect(figure('Open deals')).toBe('–');
    expect(figure('Open pipeline')).toBe('–');
    expect(figure('Expected revenue')).toBe('–');
    await screen.findByText('Alpha');
    expect(figure('Open deals')).toBe('4');
    expect(figure('Open pipeline')).toBe('$40,000');
    expect(figure('Expected revenue')).toBe('$12,000');
  });

  it('heads each column with its count, value and expected revenue, or "Last 30 days"', async () => {
    serve(sampleBoard());
    await showBoard();
    const columns = screen.getAllByRole('region').filter((r) => r.querySelector('[data-stage]'));
    expect(columns.map((r) => r.getAttribute('aria-label'))).toEqual([
      'New',
      'Qualified',
      'Proposal',
      'Negotiation',
      'Won',
      'Lost',
    ]);
    const heading = headingOf('New');
    expect(within(heading).getByLabelText('2 deals')).toHaveTextContent('2');
    expect(heading).toHaveTextContent('$20,000Expected $2,000');
    expect(headingOf('Won')).toHaveTextContent('$0Last 30 days');
  });

  it("shows each card's name, organization, value, close date and probability", async () => {
    serve(withCards('new', [deal(1, 'Alpha'), deal(2, 'Beta', { organization: null, close_date: null })]));
    await showBoard();
    const alpha = cardNamed('Alpha');
    for (const shown of ['Brightwater Clinics', '$10,000', 'Jan 15, 2027', '10% probability'])
      expect(alpha).toHaveTextContent(shown);
    const beta = cardNamed('Beta');
    for (const shown of ['No organization', '$10,000', 'No close date', '10% probability'])
      expect(beta).toHaveTextContent(shown);
    expect(within(cardNamed('Alpha')).queryByText('Late')).not.toBeInTheDocument();
  });

  it('marks a late deal with the Late chip', async () => {
    serve(withCards('new', [deal(1, 'Alpha', { is_late: true, close_date: '2026-11-20' })]));
    await showBoard();
    expect(within(cardNamed('Alpha')).getByText('Late')).toBeInTheDocument();
    expect(cardNamed('Alpha')).toHaveTextContent('Nov 20, 2026');
  });

  it('shows "Won Dec 1" or "Lost Nov 28" on a closed card, in place of the date and probability', async () => {
    const board = withCards('won', [deal(5, 'Epsilon', { probability: 100, close_date: '2026-12-01' })]);
    board.columns[5].cards = [
      deal(6, 'Zeta', { probability: 0, close_date: '2026-11-28' }),
      deal(7, 'Eta', { probability: 0, close_date: null }),
    ];
    serve(board);
    await showBoard();
    expect(cardNamed('Epsilon')).toHaveTextContent(/^EpsilonBrightwater Clinics\$10,000Won Dec 1$/);
    expect(cardNamed('Zeta')).toHaveTextContent(/Lost Nov 28$/);
    expect(cardNamed('Eta')).toHaveTextContent(/\$10,000Lost$/);
  });

  it('says "No deals" in an empty column', async () => {
    serve(sampleBoard());
    await showBoard();
    expect(within(region('Proposal')).getByText('No deals')).toBeInTheDocument();
    expect(within(region('New')).queryByText('No deals')).not.toBeInTheDocument();
  });

  it("says so when the board can't be loaded", async () => {
    fakeApi({ 'GET /api/pipeline': reply(500, { detail: 'Database locked' }) });
    renderWithApp(<Pipeline />);
    expect(await screen.findByRole('heading', { name: "Couldn't load the pipeline" })).toBeInTheDocument();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });
});

describe('opening and adding deals (PL2, PL6)', () => {
  it('opens the deal when its card is clicked', async () => {
    serve(sampleBoard());
    const { user, router } = await showBoard();
    await user.click(cardNamed('Beta'));
    expect(router.state.location.pathname).toBe('/deals/2');
  });

  it('opens the deal with Enter', async () => {
    serve(sampleBoard());
    const { user, router } = await showBoard();
    cardNamed('Gamma').focus();
    await user.keyboard('[Enter]');
    expect(router.state.location.pathname).toBe('/deals/3');
  });

  it("doesn't open a deal that exists only on screen until the server replies", async () => {
    serve(withCards('new', [deal(-1, 'Just added')]));
    const { user, router } = await showBoard();
    await user.click(cardNamed('Just added'));
    cardNamed('Just added').focus();
    await user.keyboard('[Enter]');
    expect(router.state.location.pathname).toBe('/pipeline');
  });

  it('Add deal opens the deal form at New, and Cancel closes it', async () => {
    serve(sampleBoard());
    const { user } = await showBoard();
    await user.click(screen.getByRole('button', { name: 'Add deal' }));
    const form = screen.getByRole('dialog', { name: 'Add deal' });
    expect(within(form).getByLabelText('Stage')).toHaveValue('new');
    await user.click(within(form).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it("a column's + opens the deal form at that column's stage", async () => {
    serve(sampleBoard());
    const { user } = await showBoard();
    await user.click(screen.getByRole('button', { name: 'Add deal in Negotiation' }));
    const form = screen.getByRole('dialog', { name: 'Add deal' });
    expect(within(form).getByLabelText('Stage')).toHaveValue('negotiation');
    expect(within(form).getByLabelText('Probability')).toHaveValue('75');
  });
});

describe('moving cards with the keyboard (PL3, PL4, PL8)', () => {
  it('Space, an arrow and Space move a card to another column, save it and say what changed', async () => {
    const requests = serve(sampleBoard());
    const { user } = await showBoard();
    await pickUp(user, 'Alpha', 'New');
    await press(user, 'ArrowRight', 'Alpha is in Qualified, position 1 of 2.');
    await press(user, 'Space', 'Dropped Alpha in Qualified.');

    expect(moves(requests)).toEqual([
      { method: 'POST', path: '/api/deals/1/move', body: { stage: 'qualified', after_id: null } },
    ]);
    expect(namesIn('Qualified')).toEqual(['Alpha', 'Gamma']);
    expect(namesIn('New')).toEqual(['Beta']);
    expect(await screen.findByText('Moved to Qualified.')).toBeInTheDocument();
    expect(screen.getByText(/Probability set to 25%\./)).toBeInTheDocument();
    expect(cardNamed('Alpha')).toHaveTextContent('25% probability');
    await refetched(requests);
  });

  it("changes the board's and the columns' figures as soon as the card moves", async () => {
    const requests = serve(sampleBoard());
    const { user } = await showBoard();
    await pickUp(user, 'Alpha', 'New');
    await press(user, 'ArrowRight', 'Alpha is in Qualified, position 1 of 2.');
    await press(user, 'Space', 'Dropped Alpha in Qualified.');
    await waitFor(() => expect(figure('Expected revenue')).toBe('$13,500'));
    expect(figure('Open deals')).toBe('4');
    expect(within(region('New')).getByLabelText('1 deals')).toBeInTheDocument();
    expect(headingOf('Qualified')).toHaveTextContent('$20,000Expected $5,000');
    await refetched(requests);
  });

  it('keeps the dropped card where it was dropped while the move is saved', async () => {
    const requests = serve(sampleBoard());
    const { user } = await showBoard();
    await pickUp(user, 'Alpha', 'New');
    await press(user, 'ArrowRight', 'Alpha is in Qualified, position 1 of 2.');
    // Checked straight after the drop, before the cached board has the move.
    fireEvent.keyDown(document.activeElement!, { code: 'Space', key: ' ' });
    expect(namesIn('Qualified')).toEqual(['Alpha', 'Gamma']);
    expect(namesIn('New')).toEqual(['Beta']);
    await refetched(requests);
    expect(namesIn('Qualified')).toEqual(['Alpha', 'Gamma']);
  });

  it('drops a card into an empty column', async () => {
    const requests = serve(sampleBoard(), 3, changed('qualified', 'proposal', 50));
    const { user } = await showBoard();
    await pickUp(user, 'Gamma', 'Qualified');
    await press(user, 'ArrowRight', 'Gamma is in Proposal, position 1 of 1.');
    await press(user, 'Space', 'Dropped Gamma in Proposal.');
    expect(moves(requests).map((r) => r.body)).toEqual([{ stage: 'proposal', after_id: null }]);
    expect(namesIn('Proposal')).toEqual(['Gamma']);
    expect(within(region('Qualified')).getByText('No deals')).toBeInTheDocument();
    expect(await screen.findByText('Moved to Proposal.')).toBeInTheDocument();
    await refetched(requests);
  });

  it('moves a card within its column, which changes only its place', async () => {
    const requests = serve(sampleBoard(), 1, changed('new', 'new', 10));
    const { user } = await showBoard();
    await pickUp(user, 'Alpha', 'New');
    await user.keyboard('[ArrowDown]');
    await press(user, 'Space', 'Dropped Alpha in New.');
    expect(moves(requests).map((r) => r.body)).toEqual([{ stage: 'new', after_id: 2 }]);
    expect(namesIn('New')).toEqual(['Beta', 'Alpha']);
    await refetched(requests);
    expect(screen.queryByText(/Moved to/)).not.toBeInTheDocument();
    expect(cardNamed('Alpha')).toHaveTextContent('10% probability');
  });

  it('saves nothing when a card is dropped where it started', async () => {
    const requests = serve(sampleBoard());
    const { user } = await showBoard();
    await pickUp(user, 'Beta', 'New');
    await press(user, 'Space', 'Dropped Beta in New.');
    expect(moves(requests)).toEqual([]);
    expect(namesIn('New')).toEqual(['Alpha', 'Beta']);
  });

  it('Escape puts the card back where it was, and saves nothing', async () => {
    const requests = serve(sampleBoard());
    const { user } = await showBoard();
    await pickUp(user, 'Alpha', 'New');
    await press(user, 'ArrowRight', 'Alpha is in Qualified, position 1 of 2.');
    await press(user, 'Escape', 'Put Alpha back in New.');
    expect(namesIn('New')).toEqual(['Alpha', 'Beta']);
    expect(namesIn('Qualified')).toEqual(['Gamma']);
    expect(moves(requests)).toEqual([]);
  });

  it("puts the card back and says so when the move can't be saved (PF2)", async () => {
    const requests = serve(sampleBoard(), 1, reply(500, { detail: 'Database locked' }));
    const { user } = await showBoard();
    await pickUp(user, 'Alpha', 'New');
    await press(user, 'ArrowRight', 'Alpha is in Qualified, position 1 of 2.');
    await press(user, 'Space', 'Dropped Alpha in Qualified.');
    expect(
      await screen.findByText("Couldn't move the deal. Check that Accountable is still running, then try again."),
    ).toBeInTheDocument();
    await waitFor(() => expect(namesIn('New')).toEqual(['Alpha', 'Beta']));
    expect(namesIn('Qualified')).toEqual(['Gamma']);
    expect(figure('Expected revenue')).toBe('$12,000');
    await refetched(requests);
  });

  it('leaves a faded copy in the old column while the card is over another one', async () => {
    serve(sampleBoard());
    const { user } = await showBoard();
    await pickUp(user, 'Alpha', 'New');
    await press(user, 'ArrowRight', 'Alpha is in Qualified, position 1 of 2.');
    // The copy is for the eye: it's hidden from screen readers and isn't one of New's cards.
    const copy = within(region('New')).getByText('Alpha').parentElement!;
    expect(copy).toHaveAttribute('aria-hidden', 'true');
    expect(namesIn('New')).toEqual(['Beta']);
    await press(user, 'Escape', 'Put Alpha back in New.');
    expect(within(region('New')).getAllByText('Alpha')).toHaveLength(1);
  });

  it('shows the grabbing hand while a card is dragged', async () => {
    serve(sampleBoard());
    const { user } = await showBoard();
    await pickUp(user, 'Alpha', 'New');
    expect(document.body).toHaveClass('dragging-card');
    await press(user, 'Escape', 'Put Alpha back in New.');
    expect(document.body).not.toHaveClass('dragging-card');
  });

  it('moves cards the same way with reduced motion', async () => {
    const matchMedia = window.matchMedia;
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      ...matchMedia(query),
      matches: query === '(prefers-reduced-motion: reduce)',
    }));
    const requests = serve(sampleBoard());
    const { user } = await showBoard();
    await pickUp(user, 'Alpha', 'New');
    await press(user, 'ArrowRight', 'Alpha is in Qualified, position 1 of 2.');
    await press(user, 'Space', 'Dropped Alpha in Qualified.');
    expect(moves(requests).map((r) => r.body)).toEqual([{ stage: 'qualified', after_id: null }]);
    expect(namesIn('Qualified')).toEqual(['Alpha', 'Gamma']);
    await refetched(requests);
  });
});

describe('a long column (PF3)', () => {
  const many = Array.from({ length: 30 }, (_, i) => deal(101 + i, `Deal ${i + 1}`));

  it('draws only the cards in view', async () => {
    serve(withCards('new', many));
    await showBoard();
    const drawn = namesIn('New');
    expect(drawn[0]).toBe('Deal 1');
    expect(drawn.length).toBeGreaterThan(4);
    expect(drawn.length).toBeLessThan(15);
  });

  it('always draws the card being dragged, even scrolled out of view', async () => {
    serve(withCards('new', many));
    const { user } = await showBoard();
    await pickUp(user, 'Deal 1', 'New');
    const cards = region('New').querySelector<HTMLElement>('[data-stage]')!;
    Object.defineProperty(cards, 'scrollTop', { configurable: true, value: 20 * CARD_STEP });
    fireEvent.scroll(cards);
    await waitFor(() => expect(namesIn('New')).toContain('Deal 25'));
    expect(namesIn('New')).toContain('Deal 1');
    expect(namesIn('New')).not.toContain('Deal 5');
    await press(user, 'Escape', 'Put Deal 1 back in New.');
  });
});
