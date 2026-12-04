import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { Deal, MoveRequest, Stage } from '../api/types';
import { longDate, todayISO } from '../lib/format';
import { fakeApi, reply, type FakeRequest } from '../test/fakeApi';
import { renderWithApp } from '../test/render';
import { DealPage } from './DealPage';
import { Deals } from './Deals';
import { asked, noTimeline, subscription, tablePage, tracking, who } from '../test/records';

/** The page at its real address, with the Deals table it goes back to. */
function openAt(path: string) {
  return renderWithApp(
    <Routes>
      <Route path="/deals/:id" element={<DealPage />} />
      <Route path="/deals" element={<Deals />} />
    </Routes>,
    path,
  );
}

/** Serves `deal` as deal 3, as the server would, with who added it and last changed it. */
const serve = (deal: Deal, people: typeof who | { added_by: null; changed_by: null } = who) => ({
  'GET /api/deals/3': { ...deal, ...people },
  'GET /api/deals/3/timeline': noTimeline,
});

/** A figure's label and what it shows: "Probability" gives its "50%". */
const figure = (label: string) => screen.getByText(label).parentElement!;

const stageRow = () => screen.getByRole('navigation', { name: 'Stage' });

describe("a deal's page (RP3)", () => {
  it('shows its name, stage, value, probability, expected revenue and close date, with Late', async () => {
    fakeApi(serve(subscription));
    openAt('/deals/3');

    const name = await screen.findByRole('heading', { level: 1, name: 'Brightwater annual subscription' });
    expect(name.parentElement).toHaveTextContent('Proposal');
    expect(name.parentElement).toHaveTextContent('Late');
    expect(screen.getByRole('link', { name: 'Deals' })).toHaveAttribute('href', '/deals');
    expect(figure('Value')).toHaveTextContent('$18,500');
    expect(figure('Probability')).toHaveTextContent('50%');
    expect(figure('Expected revenue')).toHaveTextContent('$9,250');
    expect(figure('Close date')).toHaveTextContent('Nov 20, 2026');
    expect(figure('Close date')).toHaveTextContent('Late');
  });

  it('shows its organization and main contact, each opening their page', async () => {
    fakeApi(serve(subscription));
    openAt('/deals/3');

    const details = await screen.findByRole('region', { name: 'Details' });
    expect(within(details).getByRole('link', { name: 'Brightwater Clinics' })).toHaveAttribute(
      'href',
      '/organizations/1',
    );
    expect(within(details).getByRole('link', { name: 'Maya Chen' })).toHaveAttribute('href', '/contacts/5');
    expect(details).toHaveTextContent('Proposal');
  });

  it('ends its details with who added it and who last changed it, and when (RP5)', async () => {
    fakeApi(serve({ ...subscription, updated_at: '2026-11-30T16:45:00' }));
    openAt('/deals/3');

    const details = await screen.findByRole('region', { name: 'Details' });
    expect(within(details).getByText('Added').nextSibling).toHaveTextContent('Robin Voss · Nov 1, 2026');
    expect(within(details).getByText('Last changed').nextSibling).toHaveTextContent('Tess Marsh · Nov 30, 2026');
  });

  it('names the sample data where a person would be (SD8)', async () => {
    fakeApi(serve(subscription, { added_by: null, changed_by: null }));
    openAt('/deals/3');

    const details = await screen.findByRole('region', { name: 'Details' });
    expect(within(details).getByText('Added').nextSibling).toHaveTextContent('Sample data · Nov 1, 2026');
    expect(within(details).getByText('Last changed').nextSibling).toHaveTextContent('Sample data · Nov 1, 2026');
  });

  it('says "No organization", "No contact" and None when they are missing', async () => {
    fakeApi({ 'GET /api/deals/4': { ...tracking, ...who }, 'GET /api/deals/4/timeline': noTimeline });
    openAt('/deals/4');

    const details = await screen.findByRole('region', { name: 'Details' });
    expect(details).toHaveTextContent('No organization');
    expect(details).toHaveTextContent('No contact');
    expect(figure('Close date')).toHaveTextContent('None');
    expect(screen.queryByText('Late')).not.toBeInTheDocument();
  });

  it('shows the day it was won, and no expected revenue', async () => {
    fakeApi(serve({ ...subscription, stage: 'won', probability: 100, close_date: '2026-11-28', is_late: false }));
    openAt('/deals/3');

    expect(await screen.findByText('Won on')).toBeInTheDocument();
    expect(figure('Won on')).toHaveTextContent('Nov 28, 2026');
    expect(screen.queryByText('Expected revenue')).not.toBeInTheDocument();
  });

  it('shows the day it was lost', async () => {
    fakeApi(serve({ ...subscription, stage: 'lost', probability: 0, close_date: '2026-11-27', is_late: false }));
    openAt('/deals/3');

    expect(await screen.findByText('Lost on')).toBeInTheDocument();
    expect(figure('Lost on')).toHaveTextContent('Nov 27, 2026');
  });
});

describe('the row of stages (RP3, ST1, ST2)', () => {
  /** The server: deal 3, which a move changes to the new stage with its usual probability. */
  function serveMoves() {
    let deal = subscription;
    const probability: Record<Stage, number> = {
      new: 10,
      qualified: 25,
      proposal: 50,
      negotiation: 75,
      won: 100,
      lost: 0,
    };
    return fakeApi({
      'GET /api/deals/3': () => deal,
      'GET /api/deals/3/timeline': noTimeline,
      'POST /api/deals/3/move': ({ body }: FakeRequest) => {
        const { stage } = body as MoveRequest;
        const closed = stage === 'won' || stage === 'lost';
        const from = deal.stage;
        deal = {
          ...deal,
          stage,
          probability: probability[stage],
          expected: Math.round((deal.value * probability[stage]) / 100),
          close_date: closed ? todayISO() : deal.close_date,
          is_late: !closed && deal.is_late,
        };
        const changes = { stage_changed: true, from_stage: from, to_stage: stage, probability: deal.probability };
        return { deal, changes: { ...changes, close_date_set: null, became_customer: null } };
      },
    });
  }

  it('shows the six stages, with the current one marked', async () => {
    fakeApi(serve(subscription));
    openAt('/deals/3');

    await screen.findByRole('heading', { level: 1, name: 'Brightwater annual subscription' });
    const stages = within(stageRow()).getAllByRole('button');
    expect(stages.map((s) => s.textContent)).toEqual(['New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost']);
    expect(stages.filter((s) => s.getAttribute('aria-current') === 'step').map((s) => s.textContent)).toEqual([
      'Proposal',
    ]);
  });

  it("moves the deal to the stage that is clicked, with that stage's probability", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = serveMoves();
    openAt('/deals/3');
    await screen.findByRole('heading', { level: 1, name: 'Brightwater annual subscription' });

    await user.click(within(stageRow()).getByRole('button', { name: 'Proposal' }));
    await user.click(within(stageRow()).getByRole('button', { name: 'Negotiation' }));

    await waitFor(() => expect(figure('Probability')).toHaveTextContent('75%'));
    expect(figure('Expected revenue')).toHaveTextContent('$13,875');
    expect(within(stageRow()).getByRole('button', { name: 'Negotiation' })).toHaveAttribute('aria-current', 'step');
    expect(within(stageRow()).getByRole('button', { name: 'Proposal' })).not.toHaveAttribute('aria-current');
    await waitFor(() => expect(asked(requests)).toContain('POST /api/deals/3/move'));
    const moves = requests.filter((r) => r.method === 'POST');
    expect(moves.map((r) => r.body)).toEqual([{ stage: 'negotiation', after_id: null }]);
  });

  it('sets the close date to today when the deal is won', async () => {
    const user = userEvent.setup({ delay: null });
    serveMoves();
    openAt('/deals/3');
    await screen.findByRole('heading', { level: 1, name: 'Brightwater annual subscription' });

    await user.click(within(stageRow()).getByRole('button', { name: 'Won' }));

    expect(await screen.findByText('Won on')).toBeInTheDocument();
    expect(figure('Won on')).toHaveTextContent(longDate(todayISO()));
    expect(figure('Probability')).toHaveTextContent('100%');
    expect(screen.queryByText('Expected revenue')).not.toBeInTheDocument();
    expect(screen.queryByText('Late')).not.toBeInTheDocument();
  });
});

describe('logging and editing from the page (RP3)', () => {
  it('Log activity opens the activity form, and Cancel closes it', async () => {
    const user = userEvent.setup({ delay: null });
    fakeApi(serve(subscription));
    openAt('/deals/3');

    await user.click(await screen.findByRole('button', { name: 'Log activity' }));
    const dialog = await screen.findByRole('dialog', { name: 'Log activity' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it("Edit opens the deal's form with its details", async () => {
    const user = userEvent.setup({ delay: null });
    fakeApi(serve(subscription));
    openAt('/deals/3');

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit deal' });
    expect(within(dialog).getByLabelText(/^Name/)).toHaveValue('Brightwater annual subscription');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('deleting from the page (DE1, DE3)', () => {
  it('asks first, then deletes it and goes back to the Deals table', async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({
      ...serve(subscription),
      'GET /api/deals/3/delete-impact': { activities: 2 },
      'DELETE /api/deals/3': undefined,
      'GET /api/deals': tablePage([tracking], 1, 1),
    });
    const { router } = openAt('/deals/3');

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Delete Brightwater annual subscription?');
    expect(dialog).toHaveTextContent('Its 2 activities will be deleted.');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('heading', { level: 1, name: /^Deals/ })).toHaveTextContent('Deals · 1');
    expect(router.state.location.pathname).toBe('/deals');
    await waitFor(() => expect(asked(requests)).toContain('DELETE /api/deals/3'));
    expect(asked(requests).filter((r) => r === 'GET /api/deals/3')).toHaveLength(1);
  });
});

describe('a deal that is not there (SH4)', () => {
  it('says the deal no longer exists, with a link back to Deals', async () => {
    fakeApi({ 'GET /api/deals/9': reply(404, { detail: 'Deal not found' }) });
    openAt('/deals/9');

    expect(await screen.findByRole('heading', { name: 'This deal no longer exists' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Deals' })).toHaveAttribute('href', '/deals');
  });

  it("says when the deal couldn't be loaded", async () => {
    fakeApi({ 'GET /api/deals/3': reply(500, { detail: 'The database is locked' }) });
    openAt('/deals/3');
    expect(await screen.findByRole('heading', { name: "Couldn't load the deal" })).toBeInTheDocument();
  });
});
