import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { keys } from '../../api/keys';
import { fakeApi, reply } from '../../test/fakeApi';
import { renderWithApp } from '../../test/render';
import { Dashboard } from './Dashboard';
import { dashboardReply, emptyDashboardReply, fixTheClock, giveChartsRoom, showDashboard } from '../../test/dashboard';

fixTheClock();
giveChartsRoom();

const PANELS = ['Revenue won', 'Deals won', 'Sales funnel', 'Follow-ups', 'Recent activity'];

describe('the dashboard', () => {
  it("is headed with today's date, and shows only that while its figures are on their way", async () => {
    fakeApi({ 'GET /api/dashboard': dashboardReply() });
    renderWithApp(<Dashboard />);
    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByText('Wednesday, December 2, 2026')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Headline figures' })).not.toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Headline figures' })).toBeInTheDocument();
  });

  it('shows the headline figures, both monthly charts, the funnel, the follow-ups and recent activity', async () => {
    await showDashboard();
    expect(screen.getByRole('region', { name: 'Headline figures' })).toHaveTextContent('$486,200');
    for (const panel of PANELS) expect(screen.getByRole('region', { name: panel })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Revenue won' })).toHaveTextContent('Each month, last 12 months');
    expect(screen.getByRole('region', { name: 'Sales funnel' })).toHaveTextContent(
      'Deals created in the last 12 months',
    );
  });

  it("says so when the dashboard couldn't be loaded", async () => {
    fakeApi({ 'GET /api/dashboard': reply(500, { detail: 'Something went wrong' }) });
    renderWithApp(<Dashboard />);
    expect(await screen.findByRole('heading', { name: "Couldn't load the dashboard" })).toBeInTheDocument();
    expect(screen.getByText('Check that Accountable is still running, then refresh the page.')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Headline figures' })).not.toBeInTheDocument();
  });

  it('changes its figures without a reload after a change anywhere (DB7)', async () => {
    const before = dashboardReply();
    const after = { ...before, open: { ...before.open, value: 512_000, count: 13 } };
    let latest = before;
    const { client } = await showDashboard(before, { 'GET /api/dashboard': () => latest });
    latest = after;
    await act(() => client.invalidateQueries());
    const headlines = screen.getByRole('region', { name: 'Headline figures' });
    await waitFor(() => expect(headlines).toHaveTextContent('$512,000'));
    expect(headlines).toHaveTextContent('13 open deals');
  });

  it('keeps showing its figures when fetching them again fails', async () => {
    let fails = false;
    const { client } = await showDashboard(dashboardReply(), {
      'GET /api/dashboard': () => (fails ? reply(500, { detail: 'Something went wrong' }) : dashboardReply()),
    });
    fails = true;
    await act(() => client.invalidateQueries({ queryKey: keys.dashboard }));
    await waitFor(() => expect(client.getQueryState(keys.dashboard)?.status).toBe('error'));
    expect(screen.queryByRole('heading', { name: "Couldn't load the dashboard" })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Headline figures' })).toHaveTextContent('$486,200');
  });

  it('shows 12 months at zero and says nothing is due or has happened when there is no data at all (DB8)', async () => {
    await showDashboard(emptyDashboardReply());
    for (const chart of [/^Revenue won each month/, /^Deals won each month/]) {
      const description = screen.getByRole('img', { name: chart }).getAttribute('aria-label')!;
      expect(description.match(/\w+ 2026: \$?0\./g)).toHaveLength(12);
    }
    const followUps = screen.getByRole('region', { name: 'Follow-ups' });
    expect(within(followUps).getByRole('heading', { name: 'No follow-ups due' })).toBeInTheDocument();
    const recent = screen.getByRole('region', { name: 'Recent activity' });
    expect(within(recent).getByRole('heading', { name: 'No activity yet' })).toBeInTheDocument();
    const funnel = screen.getByRole('region', { name: 'Sales funnel' });
    expect(within(funnel).getByText('No deals created in the last 12 months')).toBeInTheDocument();
  });
});
