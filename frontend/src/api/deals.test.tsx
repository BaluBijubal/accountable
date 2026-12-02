import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider, type QueryClient, type QueryKey } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { say, sayError } from '../components/Messages';
import { boardFigures, columnFigures } from '../lib/deals';
import { STAGES } from '../lib/stages';
import { fakeApi, reply, type FakeRequest } from '../test/fakeApi';
import {
  dealImpact,
  moveMessage,
  useAddDeal,
  useDeal,
  useDealList,
  useDeleteDeal,
  useEditDeal,
  useMoveDeal,
} from './deals';
import { keys, type TableParams } from './keys';
import { makeQueryClient } from './queryClient';
import type { Deal, DealPage, MoveResult, Pipeline, PipelineCard, Ref, Stage, StageChanges } from './types';

vi.mock('../components/Messages', () => ({ say: vi.fn(), sayError: vi.fn() }));

const harborFoods: Ref = { id: 1, name: 'Harbor Foods' };

function deal(id: number, changes: Partial<Deal> = {}): Deal {
  return {
    id,
    name: `Deal ${id}`,
    organization_id: 1,
    organization: harborFoods,
    contact_id: null,
    contact: null,
    stage: 'proposal',
    value: 40_000,
    probability: 50,
    close_date: '2026-12-20',
    position: 0,
    expected: 20_000,
    is_late: false,
    created_at: '2026-11-01T17:00:00Z',
    updated_at: '2026-11-01T17:00:00Z',
    ...changes,
  };
}

const harborRenewal = deal(3, { name: 'Harbor renewal' });
const pierExpansion = deal(4, { name: 'Pier 9 expansion', value: 10_000, expected: 5_000 });
const docksidePilot = deal(5, {
  name: 'Dockside pilot',
  stage: 'negotiation',
  value: 8_000,
  probability: 75,
  expected: 6_000,
});

const PARAMS: TableParams = { q: '', sort: 'close_date', dir: 'asc', page: 1 };
const firstPage: DealPage = { items: [harborRenewal, pierExpansion, docksidePilot], total: 3, page: 1, page_size: 50 };

const card = (d: Deal): PipelineCard => ({
  id: d.id,
  name: d.name,
  organization: d.organization,
  value: d.value,
  probability: d.probability,
  close_date: d.close_date,
  is_late: d.is_late,
});

function board(cards: Partial<Record<Stage, PipelineCard[]>>): Pipeline {
  const columns = STAGES.map((stage) => {
    const list = cards[stage] ?? [];
    return { stage, cards: list, ...columnFigures(stage, list) };
  });
  return { board: boardFigures(columns), columns };
}

const startingBoard = board({
  proposal: [card(harborRenewal), card(pierExpansion)],
  negotiation: [card(docksidePilot)],
});

/** The table's first page, deal 3's page and the board, all loaded. */
function setup() {
  const client = makeQueryClient();
  client.setQueryData(keys.dealList(PARAMS), firstPage);
  client.setQueryData(keys.deal(3), harborRenewal);
  client.setQueryData(keys.pipeline, startingBoard);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}

const listed = (client: QueryClient) => client.getQueryData<DealPage>(keys.dealList(PARAMS));
const row = (client: QueryClient, id: number) => listed(client)?.items.find((d) => d.id === id);
const detail = (client: QueryClient, id = 3) => client.getQueryData<Deal>(keys.deal(id));
const pipeline = (client: QueryClient) => client.getQueryData<Pipeline>(keys.pipeline);
const column = (client: QueryClient, stage: Stage) => pipeline(client)?.columns.find((c) => c.stage === stage);
const cardIds = (client: QueryClient, stage: Stage) => column(client, stage)?.cards.map((c) => c.id);
const isInvalidated = (client: QueryClient, key: QueryKey) => client.getQueryState(key)?.isInvalidated;

async function succeeds(result: { current: { isSuccess: boolean } }) {
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
}

async function fails(result: { current: { isError: boolean } }) {
  await waitFor(() => expect(result.current.isError).toBe(true));
}

const enterAValue = reply(422, { detail: [{ field: 'value', message: 'Enter a value' }] });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 1, 12, 0));
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('reading deals', () => {
  it('reads a page of the table with its search, sort and page', async () => {
    const requests = fakeApi({ 'GET /api/deals': firstPage });
    const { wrapper } = setup();
    const params: TableParams = { q: 'harbor', sort: 'value', dir: 'desc', page: 2 };
    const { result } = renderHook(() => useDealList(params), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual(firstPage));
    expect(requests.map((r) => r.path)).toEqual(['/api/deals?q=harbor&sort=value&dir=desc&page=2']);
  });

  it('reads one deal, but only once it is enabled', async () => {
    const requests = fakeApi({ 'GET /api/deals/4': pierExpansion });
    const { wrapper } = setup();
    const { result, rerender } = renderHook(({ enabled }) => useDeal(4, enabled), {
      wrapper,
      initialProps: { enabled: false },
    });
    expect(requests).toHaveLength(0);
    rerender({ enabled: true });
    await waitFor(() => expect(result.current.data).toEqual(pierExpansion));
    expect(requests.map((r) => r.path)).toEqual(['/api/deals/4']);
  });

  it('reads what deleting a deal would remove', async () => {
    fakeApi({ 'GET /api/deals/3/delete-impact': { activities: 2 } });
    await expect(dealImpact(3)).resolves.toEqual({ activities: 2 });
  });
});

describe('what a move changed, in words (PL4)', () => {
  const changes = (more: Partial<StageChanges>): StageChanges => ({
    stage_changed: true,
    from_stage: 'proposal',
    to_stage: 'won',
    probability: null,
    close_date_set: null,
    became_customer: null,
    ...more,
  });

  it('names the close date and the new customer, but not the probability, for Won', () => {
    const won = changes({
      probability: 100,
      close_date_set: '2026-12-01',
      became_customer: { id: 8, name: 'Maya Chen' },
    });
    expect(moveMessage(won)).toEqual({
      title: 'Moved to Won.',
      detail: 'Close date set to Dec 1, 2026. Maya Chen is now a customer.',
    });
  });

  it('names the new probability for an open stage', () => {
    expect(moveMessage(changes({ to_stage: 'negotiation', probability: 75 }))).toEqual({
      title: 'Moved to Negotiation.',
      detail: 'Probability set to 75%.',
    });
  });

  it('gives only the stage when nothing else changed', () => {
    expect(moveMessage(changes({ to_stage: 'qualified' }))).toEqual({
      title: 'Moved to Qualified.',
      detail: undefined,
    });
  });
});

describe('adding a deal', () => {
  it('shows the new deal at the top of the table and of its column at once (FM8)', async () => {
    const requests = fakeApi({ 'POST /api/deals': (req: FakeRequest) => deal(12, req.body as Partial<Deal>) });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useAddDeal(), { wrapper });
    const body = {
      name: 'Pier 10 fit-out',
      organization_id: 1,
      value: 20_000,
      stage: 'qualified',
      probability: 30,
    } as const;

    act(() => result.current.mutate({ body, organization: harborFoods, contact: null }));
    await succeeds(result);

    expect(requests[0]).toMatchObject({ method: 'POST', path: '/api/deals', body });
    const added = listed(client)!.items[0];
    expect(added.id).toBeLessThan(0);
    expect(added).toMatchObject({
      ...body,
      organization: harborFoods,
      contact: null,
      close_date: null,
      expected: 6_000,
    });
    expect(listed(client)?.total).toBe(4);
    expect(column(client, 'qualified')?.cards).toEqual([
      {
        id: added.id,
        name: 'Pier 10 fit-out',
        organization: harborFoods,
        value: 20_000,
        probability: 30,
        close_date: null,
        is_late: false,
      },
    ]);
    expect(pipeline(client)?.board).toEqual({ count: 4, value: 78_000, expected: 37_000 });
    expect(say).toHaveBeenCalledWith(
      { title: 'Deal added.', detail: 'Pier 10 fit-out' },
      { link: { to: '/deals/12', label: 'Open' } },
    );
    expect(isInvalidated(client, keys.dealList(PARAMS))).toBe(true);
    expect(isInvalidated(client, keys.pipeline)).toBe(true);
  });

  it("gives a deal added as Won the stage's probability and today as its close date", async () => {
    fakeApi({ 'POST /api/deals': deal(12) });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useAddDeal(), { wrapper });

    act(() =>
      result.current.mutate({
        body: { name: 'Quick win', organization_id: 1, value: 5_000, stage: 'won' },
        organization: harborFoods,
        contact: null,
      }),
    );
    await succeeds(result);

    expect(listed(client)?.items[0]).toMatchObject({ probability: 100, close_date: '2026-12-01', expected: 5_000 });
    expect(column(client, 'won')?.cards.map((c) => c.name)).toEqual(['Quick win']);
    expect(pipeline(client)?.board.count).toBe(3);
  });

  it.each([
    ['won', '2026-11-02', ['Late entry']],
    ['lost', '2026-11-01', []],
    ['won', '2026-12-15', []],
  ] as const)(
    'shows a deal %s on %s on the board only if it closed in the last 30 days',
    async (stage, closed, shown) => {
      fakeApi({ 'POST /api/deals': deal(12) });
      const { client, wrapper } = setup();
      const { result } = renderHook(() => useAddDeal(), { wrapper });

      act(() =>
        result.current.mutate({
          body: { name: 'Late entry', organization_id: 1, value: 5_000, stage, close_date: closed },
          organization: harborFoods,
          contact: null,
        }),
      );
      await succeeds(result);

      expect(listed(client)?.items[0]).toMatchObject({ name: 'Late entry', stage, close_date: closed });
      expect(column(client, stage)?.cards.map((c) => c.name)).toEqual(shown);
    },
  );

  it('adds the deal to the table when the board has not been opened', async () => {
    fakeApi({ 'POST /api/deals': deal(12) });
    const { client, wrapper } = setup();
    client.removeQueries({ queryKey: keys.pipeline });
    const { result } = renderHook(() => useAddDeal(), { wrapper });

    act(() =>
      result.current.mutate({
        body: { name: 'Pier 10 fit-out', organization_id: 1, value: 20_000, stage: 'new' },
        organization: harborFoods,
        contact: null,
      }),
    );
    await succeeds(result);
    expect(listed(client)?.items[0]).toMatchObject({ name: 'Pier 10 fit-out', probability: 10 });
    expect(pipeline(client)).toBeUndefined();
  });

  it('puts the table and the board back when the save fails (SH6)', async () => {
    fakeApi({ 'POST /api/deals': enterAValue });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useAddDeal(), { wrapper });

    act(() =>
      result.current.mutate({
        body: { name: 'Pier 10 fit-out', organization_id: 1, value: 0, stage: 'new' },
        organization: harborFoods,
        contact: null,
      }),
    );
    await fails(result);
    expect(listed(client)).toEqual(firstPage);
    expect(pipeline(client)).toEqual(startingBoard);
    expect(sayError).toHaveBeenCalledWith("Couldn't add the deal. Enter a value");
    expect(say).not.toHaveBeenCalled();
  });
});

describe('editing a deal', () => {
  it('changes the deal in the table, on its page and on its card at once', async () => {
    const requests = fakeApi({
      'PATCH /api/deals/3': (req: FakeRequest) => ({ ...harborRenewal, ...(req.body as object) }),
    });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useEditDeal(), { wrapper });
    const body = { value: 60_000, close_date: '2026-11-20' };

    act(() => result.current.mutate({ id: 3, body, before: harborRenewal }));
    await succeeds(result);

    expect(requests[0]).toMatchObject({ method: 'PATCH', path: '/api/deals/3', body });
    const changed = { ...body, expected: 30_000, is_late: true, organization: harborFoods, name: 'Harbor renewal' };
    expect(detail(client)).toMatchObject(changed);
    expect(row(client, 3)).toMatchObject(changed);
    expect(cardIds(client, 'proposal')).toEqual([3, 4]);
    expect(column(client, 'proposal')?.cards[0]).toMatchObject({ value: 60_000, is_late: true });
    expect(column(client, 'proposal')?.value).toBe(70_000);
    expect(say).toHaveBeenCalledWith({ title: 'Deal saved.' });
  });

  it('moves the card to the top of its new column when the stage changes', async () => {
    fakeApi({ 'PATCH /api/deals/3': harborRenewal });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useEditDeal(), { wrapper });

    act(() => result.current.mutate({ id: 3, body: { stage: 'negotiation', probability: 75 }, before: harborRenewal }));
    await succeeds(result);

    expect(cardIds(client, 'proposal')).toEqual([4]);
    expect(cardIds(client, 'negotiation')).toEqual([3, 5]);
    expect(detail(client)).toMatchObject({ stage: 'negotiation', probability: 75, expected: 30_000 });
  });

  it('takes the card off the board when the deal closed over 30 days ago', async () => {
    fakeApi({ 'PATCH /api/deals/3': harborRenewal });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useEditDeal(), { wrapper });

    act(() =>
      result.current.mutate({ id: 3, body: { stage: 'lost', close_date: '2026-10-15' }, before: harborRenewal }),
    );
    await succeeds(result);

    expect(pipeline(client)?.columns.flatMap((c) => c.cards.map((x) => x.id))).toEqual([4, 5]);
    expect(detail(client)).toMatchObject({ stage: 'lost', is_late: false });
  });

  it('links the organization and contact chosen in the form, with or without the board loaded', async () => {
    fakeApi({ 'PATCH /api/deals/3': harborRenewal });
    const { client, wrapper } = setup();
    client.removeQueries({ queryKey: keys.pipeline });
    const { result } = renderHook(() => useEditDeal(), { wrapper });
    const pier = { id: 2, name: 'Pier Holdings' };
    const maya = { id: 8, name: 'Maya Chen' };

    act(() =>
      result.current.mutate({
        id: 3,
        body: { organization_id: 2, contact_id: 8 },
        organization: pier,
        contact: maya,
        before: harborRenewal,
      }),
    );
    await succeeds(result);

    expect(detail(client)).toMatchObject({ organization_id: 2, organization: pier, contact_id: 8, contact: maya });
    expect(row(client, 3)).toMatchObject({ organization: pier, contact: maya });
    expect(pipeline(client)).toBeUndefined();
  });

  it('puts everything back when the save fails (SH6)', async () => {
    fakeApi({ 'PATCH /api/deals/3': enterAValue });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useEditDeal(), { wrapper });

    act(() => result.current.mutate({ id: 3, body: { value: 0, stage: 'won' }, before: harborRenewal }));
    await fails(result);

    expect(detail(client)).toEqual(harborRenewal);
    expect(listed(client)).toEqual(firstPage);
    expect(pipeline(client)).toEqual(startingBoard);
    expect(sayError).toHaveBeenCalledWith("Couldn't save the deal. Enter a value");
  });
});

describe('moving a deal on the board', () => {
  const moved = (changes: Partial<StageChanges>): MoveResult => ({
    deal: harborRenewal,
    changes: {
      stage_changed: true,
      from_stage: 'proposal',
      to_stage: 'won',
      probability: null,
      close_date_set: null,
      became_customer: null,
      ...changes,
    },
  });

  it('moves the card and updates the deal everywhere at once, then says what changed', async () => {
    const requests = fakeApi({
      'POST /api/deals/3/move': moved({
        probability: 100,
        close_date_set: '2026-12-01',
        became_customer: { id: 8, name: 'Maya Chen' },
      }),
    });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useMoveDeal(), { wrapper });

    act(() => result.current.mutate({ id: 3, stage: 'won', afterId: null, from: 'proposal' }));
    await succeeds(result);

    expect(requests[0]).toMatchObject({ path: '/api/deals/3/move', body: { stage: 'won', after_id: null } });
    expect(cardIds(client, 'won')).toEqual([3]);
    expect(cardIds(client, 'proposal')).toEqual([4]);
    expect(detail(client)).toMatchObject({
      stage: 'won',
      probability: 100,
      close_date: '2026-12-01',
      expected: 40_000,
      is_late: false,
    });
    expect(row(client, 3)).toMatchObject({ stage: 'won', probability: 100 });
    expect(say).toHaveBeenCalledWith({
      title: 'Moved to Won.',
      detail: 'Close date set to Dec 1, 2026. Maya Chen is now a customer.',
    });
    expect(isInvalidated(client, keys.pipeline)).toBe(true);
    expect(isInvalidated(client, keys.deal(3))).toBe(true);
    expect(isInvalidated(client, keys.dealList(PARAMS))).toBe(true);
  });

  it('keeps the close date when the deal moves to another open stage', async () => {
    fakeApi({ 'POST /api/deals/3/move': moved({ to_stage: 'negotiation', probability: 75 }) });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useMoveDeal(), { wrapper });

    act(() => result.current.mutate({ id: 3, stage: 'negotiation', afterId: 5, from: 'proposal' }));
    await succeeds(result);

    expect(cardIds(client, 'negotiation')).toEqual([5, 3]);
    expect(detail(client)).toMatchObject({ probability: 75, close_date: '2026-12-20', expected: 30_000 });
    expect(say).toHaveBeenCalledWith({ title: 'Moved to Negotiation.', detail: 'Probability set to 75%.' });
  });

  it('only reorders the column when the card stays in it, and says nothing', async () => {
    fakeApi({ 'POST /api/deals/4/move': moved({ stage_changed: false, to_stage: 'proposal' }) });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useMoveDeal(), { wrapper });

    act(() => result.current.mutate({ id: 4, stage: 'proposal', afterId: null, from: 'proposal' }));
    await succeeds(result);

    expect(cardIds(client, 'proposal')).toEqual([4, 3]);
    expect(listed(client)).toEqual(firstPage);
    expect(detail(client)).toEqual(harborRenewal);
    expect(say).not.toHaveBeenCalled();
  });

  it("moves the deal from its own page when the board hasn't been opened", async () => {
    fakeApi({ 'POST /api/deals/3/move': moved({ to_stage: 'lost' }) });
    const { client, wrapper } = setup();
    client.removeQueries({ queryKey: keys.pipeline });
    const { result } = renderHook(() => useMoveDeal(), { wrapper });

    act(() => result.current.mutate({ id: 3, stage: 'lost', afterId: null, from: 'proposal' }));
    await succeeds(result);

    expect(detail(client)).toMatchObject({ stage: 'lost', probability: 0, close_date: '2026-12-01', expected: 0 });
    expect(pipeline(client)).toBeUndefined();
    expect(say).toHaveBeenCalledWith({ title: 'Moved to Lost.', detail: undefined });
  });

  it('puts the card back when the move fails (SH6)', async () => {
    fakeApi({ 'POST /api/deals/5/move': reply(404, { detail: 'Deal not found' }) });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useMoveDeal(), { wrapper });

    act(() => result.current.mutate({ id: 5, stage: 'won', afterId: null, from: 'negotiation' }));
    await fails(result);

    expect(pipeline(client)).toEqual(startingBoard);
    expect(listed(client)).toEqual(firstPage);
    expect(detail(client, 5)).toBeUndefined();
    expect(sayError).toHaveBeenCalledWith("Couldn't move the deal. It no longer exists.");
  });
});

describe('deleting a deal', () => {
  it('takes the deal off the table and the board at once, and forgets its page and timeline', async () => {
    const requests = fakeApi({ 'DELETE /api/deals/3': undefined });
    const { client, wrapper } = setup();
    client.setQueryData(keys.timeline('deals', 3), { pages: [], pageParams: [] });
    const { result } = renderHook(() => useDeleteDeal(), { wrapper });

    act(() => result.current.mutate({ id: 3, name: 'Harbor renewal' }));
    await succeeds(result);

    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual(['DELETE /api/deals/3']);
    expect(listed(client)).toMatchObject({ items: [pierExpansion, docksidePilot], total: 2 });
    expect(cardIds(client, 'proposal')).toEqual([4]);
    expect(pipeline(client)?.board).toEqual({ count: 2, value: 18_000, expected: 11_000 });
    expect(detail(client)).toBeUndefined();
    expect(client.getQueryData(keys.timeline('deals', 3))).toBeUndefined();
    expect(say).toHaveBeenCalledWith({ title: 'Deal deleted.', detail: 'Harbor renewal' });
  });

  it("deletes the deal from its own page when the board hasn't been opened", async () => {
    fakeApi({ 'DELETE /api/deals/3': undefined });
    const { client, wrapper } = setup();
    client.removeQueries({ queryKey: keys.pipeline });
    const { result } = renderHook(() => useDeleteDeal(), { wrapper });

    act(() => result.current.mutate({ id: 3, name: 'Harbor renewal' }));
    await succeeds(result);

    expect(listed(client)?.total).toBe(2);
    expect(pipeline(client)).toBeUndefined();
  });

  it('puts the deal back when the delete fails (SH6)', async () => {
    fakeApi({ 'DELETE /api/deals/3': reply(404, { detail: 'Deal not found' }) });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useDeleteDeal(), { wrapper });

    act(() => result.current.mutate({ id: 3, name: 'Harbor renewal' }));
    await fails(result);

    expect(listed(client)).toEqual(firstPage);
    expect(pipeline(client)).toEqual(startingBoard);
    expect(detail(client)).toEqual(harborRenewal);
    expect(sayError).toHaveBeenCalledWith("Couldn't delete the deal. It no longer exists.");
  });
});
