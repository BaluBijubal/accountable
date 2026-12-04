import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { addDays, format } from 'date-fns';
import { describe, expect, it } from 'vitest';
import type { Activity } from '../api/types';
import { today } from '../lib/format';
import { fakeApi, type FakeRequest } from '../test/fakeApi';
import { renderWithApp } from '../test/render';
import { Messages } from './Messages';
import { Timeline } from './Timeline';

const DEAL = { kind: 'deal', id: 3, name: 'Brightwater annual subscription' } as const;
const MAYA = { kind: 'contact', id: 5, name: 'Maya Chen' } as const;

/** A date this many days from today, as the API sends it. */
const inDays = (days: number) => format(addDays(today(), days), 'yyyy-MM-dd');

function entry(id: number, description: string, more: Partial<Activity> = {}): Activity {
  return {
    id,
    type: 'note',
    kind: 'logged',
    description,
    occurred_at: '2026-11-30T15:20:00',
    follow_up_date: null,
    done: false,
    contact_id: null,
    deal_id: DEAL.id,
    record: DEAL,
    added_by: 'Robin Voss',
    created_at: '2026-11-30T15:20:00',
    updated_at: '2026-11-30T15:20:00',
    ...more,
  };
}

/** The backend, holding the deal's timeline: ticks, edits and deletes change what it sends next. */
function fakeBackend(start: Activity[], path = '/api/deals/3/timeline') {
  let entries = [...start];
  const change = (id: number, request: FakeRequest) => {
    entries = entries.map((e) => (e.id === id ? { ...e, ...(request.body as Partial<Activity>) } : e));
    return entries.find((e) => e.id === id);
  };
  const routes: Record<string, unknown> = { [`GET ${path}`]: () => ({ items: entries, has_more: false }) };
  for (const { id } of start) {
    routes[`PATCH /api/activities/${id}`] = (request: FakeRequest) => change(id, request);
    routes[`DELETE /api/activities/${id}`] = () => {
      entries = entries.filter((e) => e.id !== id);
    };
  }
  return fakeApi(routes);
}

function renderTimeline(props: Partial<Parameters<typeof Timeline>[0]> = {}) {
  return renderWithApp(
    <>
      <Timeline kind="deals" id={3} self={DEAL} {...props} />
      <Messages />
    </>,
    '/deals/3',
  );
}

const timeline = () => screen.getByRole('region', { name: 'Timeline' });
const entries = () => within(timeline()).getAllByRole('listitem');
const entryFor = (description: string) => {
  const found = entries().find((item) => within(item).queryByText(description));
  if (!found) throw new Error(`No timeline entry "${description}"`);
  return found;
};
const sent = (requests: FakeRequest[], method: string) => requests.filter((r) => r.method === method);

describe('Timeline (AC2 to AC6)', () => {
  it('says it is loading until the entries arrive, newest first as the server sends them', async () => {
    fakeBackend([entry(2, 'Sent the proposal'), entry(1, 'First call')]);
    renderTimeline();
    expect(timeline()).toHaveTextContent('Loading the timeline');
    expect(timeline()).toHaveTextContent('Newest first');
    await screen.findByText('Sent the proposal');
    expect(entries().map((item) => within(item).getByRole('paragraph').textContent)).toEqual([
      'Sent the proposal',
      'First call',
    ]);
  });

  it('names who added each entry after the time, and the sample data where no one did (PE3)', async () => {
    fakeBackend([
      entry(2, 'Called Maya', { added_by: 'Tess Marsh' }),
      entry(1, 'From the sample data', { added_by: null }),
    ]);
    renderTimeline();
    await screen.findByText('Called Maya');
    expect(entryFor('Called Maya')).toHaveTextContent('Nov 30, 2026 at 3:20 PM · Tess Marsh');
    expect(entryFor('From the sample data')).toHaveTextContent('Nov 30, 2026 at 3:20 PM · Sample data');
  });

  it('shows each entry with an icon for its type, the description and when it happened', async () => {
    fakeBackend([
      entry(5, 'Moved from Proposal to Negotiation', { kind: 'stage_change' }),
      entry(4, 'Became a customer when Brightwater annual subscription was won', {
        kind: 'became_customer',
        record: MAYA,
      }),
      entry(3, 'Called Maya', { type: 'call' }),
      entry(2, 'Emailed the contract', { type: 'email' }),
      entry(1, 'Budget approved', { occurred_at: '2026-11-02T09:05:00' }),
    ]);
    renderTimeline();
    await screen.findByText('Called Maya');
    expect(entryFor('Moved from Proposal to Negotiation')).toHaveTextContent('Stage change');
    expect(entryFor('Became a customer when Brightwater annual subscription was won')).toHaveTextContent(
      'Became a customer',
    );
    expect(entryFor('Called Maya')).toHaveTextContent('Call');
    expect(entryFor('Emailed the contract')).toHaveTextContent('Email');
    expect(entryFor('Budget approved')).toHaveTextContent('Note');
    expect(entryFor('Budget approved')).toHaveTextContent('Nov 2, 2026 at 9:05 AM · Robin Voss');
    expect(within(entryFor('Called Maya')).getByText('Nov 30, 2026 at 3:20 PM')).toHaveAttribute(
      'datetime',
      '2026-11-30T15:20:00',
    );
  });

  it('says where an entry was logged, except on the record whose page it is', async () => {
    fakeBackend([
      entry(3, 'On this deal'),
      entry(2, 'Logged on Maya', { record: MAYA, deal_id: null, contact_id: 5 }),
      entry(1, 'Logged on another deal', { record: { kind: 'deal', id: 4, name: 'Northwind pilot' } }),
    ]);
    renderTimeline();
    await screen.findByText('On this deal');
    expect(within(entryFor('On this deal')).queryByRole('link')).not.toBeInTheDocument();
    expect(within(entryFor('Logged on Maya')).getByRole('link', { name: 'with Maya Chen' })).toHaveAttribute(
      'href',
      '/contacts/5',
    );
    expect(
      within(entryFor('Logged on another deal')).getByRole('link', { name: 'on Northwind pilot' }),
    ).toHaveAttribute('href', '/deals/4');
  });

  it("says where every entry was logged on an organization's timeline", async () => {
    fakeBackend(
      [entry(2, 'Logged on Maya', { record: MAYA }), entry(1, 'Logged on the deal')],
      '/api/organizations/12/timeline',
    );
    renderTimeline({ kind: 'organizations', id: 12, self: undefined });
    await screen.findByText('Logged on Maya');
    expect(within(entryFor('Logged on Maya')).getByRole('link', { name: 'with Maya Chen' })).toBeInTheDocument();
    expect(
      within(entryFor('Logged on the deal')).getByRole('link', { name: 'on Brightwater annual subscription' }),
    ).toBeInTheDocument();
  });

  it('shows each follow-up as due, overdue or done, with a tick box', async () => {
    fakeBackend([
      entry(3, 'Send the renewal', { follow_up_date: inDays(3) }),
      entry(2, 'Chase the invoice', { follow_up_date: inDays(-2) }),
      entry(1, 'Book the demo', { follow_up_date: inDays(-5), done: true }),
      entry(0, 'No follow-up here'),
    ]);
    renderTimeline();
    await screen.findByText('Send the renewal');
    expect(entryFor('Send the renewal')).toHaveTextContent('Due in 3 days');
    expect(screen.getByRole('checkbox', { name: 'Mark follow-up done: Send the renewal' })).not.toBeChecked();
    expect(entryFor('Chase the invoice')).toHaveTextContent('2 days overdue');
    expect(entryFor('Book the demo')).toHaveTextContent('Done');
    expect(screen.getByRole('checkbox', { name: 'Follow-up done: Book the demo' })).toBeChecked();
    expect(within(entryFor('No follow-up here')).queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('ticks a follow-up as done at once, says so, and Undo reopens it (AC5)', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeBackend([entry(9, 'Call Maya about the renewal', { follow_up_date: inDays(1) })]);
    renderTimeline();
    await user.click(await screen.findByRole('checkbox', { name: 'Mark follow-up done: Call Maya about the renewal' }));

    expect(screen.getByRole('checkbox', { name: 'Follow-up done: Call Maya about the renewal' })).toBeChecked();
    expect(entryFor('Call Maya about the renewal')).toHaveTextContent('Done');
    const undo = await screen.findByRole('button', { name: 'Undo' });
    expect(screen.getByRole('region', { name: /Notifications/ })).toHaveTextContent(
      'Follow-up done. Call Maya about the renewal',
    );
    expect(sent(requests, 'PATCH').map((r) => [r.path, r.body])).toEqual([['/api/activities/9', { done: true }]]);

    await user.click(undo);

    await waitFor(() =>
      expect(
        screen.getByRole('checkbox', { name: 'Mark follow-up done: Call Maya about the renewal' }),
      ).not.toBeChecked(),
    );
    expect(entryFor('Call Maya about the renewal')).toHaveTextContent('Due tomorrow');
    expect(sent(requests, 'PATCH').map((r) => [r.path, r.body])).toEqual([
      ['/api/activities/9', { done: true }],
      ['/api/activities/9', { done: false }],
    ]);
  });

  it('reopens a ticked follow-up with no message', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeBackend([entry(9, 'Book the demo', { follow_up_date: inDays(-1), done: true })]);
    renderTimeline();
    await user.click(await screen.findByRole('checkbox', { name: 'Follow-up done: Book the demo' }));
    expect(screen.getByRole('checkbox', { name: 'Mark follow-up done: Book the demo' })).not.toBeChecked();
    await waitFor(() => expect(sent(requests, 'PATCH')).toHaveLength(1));
    expect(sent(requests, 'PATCH')[0].body).toEqual({ done: false });
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
  });

  it('deletes an entry after asking, and says so (AC4, DE1)', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeBackend([entry(9, 'Called Maya'), entry(8, 'Sent the proposal')]);
    renderTimeline();
    await screen.findByText('Called Maya');
    await user.click(within(entryFor('Called Maya')).getByRole('button', { name: 'Delete activity' }));

    const dialog = await screen.findByRole('alertdialog', { name: 'Delete this activity?' });
    expect(dialog).toHaveTextContent("This can't be undone.");
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(screen.queryByText('Called Maya')).not.toBeInTheDocument());
    expect(screen.getByText('Sent the proposal')).toBeInTheDocument();
    expect(await screen.findByText('Activity deleted.')).toBeInTheDocument();
    expect(sent(requests, 'DELETE').map((r) => r.path)).toEqual(['/api/activities/9']);
  });

  it('edits an entry, automatic ones included, in the activity form (AC4)', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeBackend([entry(9, 'Moved from Proposal to Negotiation', { kind: 'stage_change' })]);
    renderTimeline();
    await screen.findByText('Moved from Proposal to Negotiation');
    await user.click(
      within(entryFor('Moved from Proposal to Negotiation')).getByRole('button', { name: 'Edit activity' }),
    );

    const form = await screen.findByRole('dialog', { name: 'Edit activity' });
    const description = within(form).getByRole('textbox', { name: /Description/ });
    expect(description).toHaveValue('Moved from Proposal to Negotiation');
    await user.clear(description);
    await user.type(description, 'Moved to Negotiation after the call');
    await user.click(within(form).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Moved to Negotiation after the call')).toBeInTheDocument();
    expect(entryFor('Moved to Negotiation after the call')).toHaveTextContent('Stage change');
    expect(sent(requests, 'PATCH')[0]).toMatchObject({
      path: '/api/activities/9',
      body: { description: 'Moved to Negotiation after the call' },
    });
  });

  it('closes the activity form on Cancel, changing nothing', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeBackend([entry(9, 'Called Maya')]);
    renderTimeline();
    await screen.findByText('Called Maya');
    await user.click(within(entryFor('Called Maya')).getByRole('button', { name: 'Edit activity' }));
    await user.click(
      within(await screen.findByRole('dialog', { name: 'Edit activity' })).getByRole('button', { name: 'Cancel' }),
    );

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sent(requests, 'PATCH')).toEqual([]);
  });

  it("can't tick, edit or delete an entry that is still being saved", async () => {
    fakeBackend([entry(-1, 'Just logged', { follow_up_date: inDays(2) }), entry(1, 'Saved earlier')]);
    renderTimeline();
    await screen.findByText('Just logged');
    expect(screen.getByRole('checkbox', { name: 'Mark follow-up done: Just logged' })).toBeDisabled();
    expect(within(entryFor('Just logged')).queryByRole('button')).not.toBeInTheDocument();
    expect(within(entryFor('Saved earlier')).getByRole('button', { name: 'Edit activity' })).toBeInTheDocument();
  });

  it('shows 50 entries at first, then Show more brings the next ones (AC6)', async () => {
    const user = userEvent.setup({ delay: null });
    const first = Array.from({ length: 50 }, (_, i) => entry(100 - i, `Entry ${100 - i}`));
    const requests = fakeApi({
      'GET /api/deals/3/timeline': { items: first, has_more: true },
      'GET /api/deals/3/timeline?offset=50': { items: [entry(50, 'Entry 50'), entry(49, 'Entry 49')], has_more: false },
    });
    renderTimeline();
    await screen.findByText('Entry 100');
    expect(entries()).toHaveLength(50);

    await user.click(screen.getByRole('button', { name: 'Show more' }));

    expect(await screen.findByText('Entry 49')).toBeInTheDocument();
    expect(entries()).toHaveLength(52);
    expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument();
    expect(requests.map((r) => r.path)).toEqual(['/api/deals/3/timeline', '/api/deals/3/timeline?offset=50']);
  });

  it('suggests logging an activity when a deal has none', async () => {
    fakeBackend([]);
    renderTimeline();
    expect(await screen.findByRole('heading', { name: 'No activity yet' })).toBeInTheDocument();
    expect(timeline()).toHaveTextContent('Log a note, call or email to start the timeline.');
  });

  it("says where an organization's activities come from when it has none", async () => {
    fakeBackend([], '/api/organizations/12/timeline');
    renderTimeline({ kind: 'organizations', id: 12, self: undefined });
    expect(await screen.findByRole('heading', { name: 'No activity yet' })).toBeInTheDocument();
    expect(timeline()).toHaveTextContent('Activities logged on its contacts and deals show here.');
  });

  it("doesn't fetch while the page is being left", async () => {
    const requests = fakeBackend([entry(1, 'Called Maya')]);
    renderTimeline({ enabled: false });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(timeline()).toHaveTextContent('Loading the timeline');
    expect(requests).toEqual([]);
  });
});
