/**
 * Sample dashboard figures for the dashboard's tests, a fixed "today" for them, room for the
 * charts to draw in (jsdom gives them none), and the dashboard on screen with a fake backend.
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, vi } from 'vitest';
import type { Dashboard as DashboardReply, FollowUp, FunnelStage, MonthFigures, RecentActivity } from '../api/types';
import { Messages } from '../components/Messages';
import { fakeApi } from './fakeApi';
import { renderWithApp } from './render';
import { Dashboard } from '../screens/Dashboard/Dashboard';

/** Wednesday, December 2, 2026: December is this month, and November the last one. */
export const TODAY = new Date(2026, 11, 2, 10, 0);

/** Every test in the file runs on TODAY. Only the date is faked, so timers still run. */
export function fixTheClock() {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: true });
    vi.setSystemTime(TODAY);
  });
  afterEach(() => vi.useRealTimers());
}

export const CHART_WIDTH = 600;

/**
 * jsdom measures everything as 0 by 0, and the charts draw nothing at zero width. Only boxes get
 * room: text still measures nothing, so no axis label is hidden for overlapping the next.
 */
export function giveChartsRoom() {
  beforeEach(() => {
    vi.spyOn(HTMLDivElement.prototype, 'getBoundingClientRect').mockReturnValue(
      DOMRect.fromRect({ width: CHART_WIDTH, height: 300 }),
    );
  });
  afterEach(() => vi.restoreAllMocks());
}

/** Revenue and deals won each month: June is the best month for revenue, June and September tie for deals. */
export const MONTHS: MonthFigures[] = [
  { month: '2026-01', revenue: 40_000, deals: 3 },
  { month: '2026-02', revenue: 25_000, deals: 2 },
  { month: '2026-03', revenue: 0, deals: 0 },
  { month: '2026-04', revenue: 61_200, deals: 4 },
  { month: '2026-05', revenue: 30_000, deals: 2 },
  { month: '2026-06', revenue: 121_450, deals: 7 },
  { month: '2026-07', revenue: 50_000, deals: 3 },
  { month: '2026-08', revenue: 45_000, deals: 3 },
  { month: '2026-09', revenue: 80_000, deals: 7 },
  { month: '2026-10', revenue: 20_000, deals: 1 },
  { month: '2026-11', revenue: 70_000, deals: 5 },
  { month: '2026-12', revenue: 15_000, deals: 1 },
];

export const FUNNEL: FunnelStage[] = [
  { stage: 'new', count: 40, value: 520_000, share: null },
  { stage: 'qualified', count: 34, value: 457_600, share: 88 },
  { stage: 'proposal', count: 22, value: 301_000, share: 66 },
  { stage: 'negotiation', count: 15, value: 210_700, share: 70 },
  { stage: 'won', count: 9, value: 121_450, share: 58 },
];

const BRIGHTWATER = { kind: 'deal', id: 7, name: 'Brightwater annual subscription' } as const;
const MAYA = { kind: 'contact', id: 3, name: 'Maya Chen' } as const;

/** Oldest first, as the API sends them. */
export const OVERDUE: FollowUp[] = [
  { id: 21, description: 'Send the revised quote', follow_up_date: '2026-11-25', record: BRIGHTWATER },
  { id: 22, description: 'Call about the renewal', follow_up_date: '2026-12-01', record: MAYA },
];

/** Soonest first, as the API sends them. */
export const UPCOMING: FollowUp[] = [
  { id: 23, description: 'Check in after the demo', follow_up_date: '2026-12-02', record: MAYA },
  { id: 24, description: 'Book the kickoff call', follow_up_date: '2026-12-05', record: BRIGHTWATER },
];

export const RECENT: RecentActivity[] = [
  {
    id: 31,
    type: 'call',
    kind: 'logged',
    description: 'Talked through pricing',
    occurred_at: '2026-12-01T15:20:00',
    record: MAYA,
    added_by: 'Robin Voss',
  },
  {
    id: 32,
    type: 'note',
    kind: 'stage_change',
    description: 'Moved from Proposal to Negotiation',
    occurred_at: '2026-11-30T09:05:00',
    record: BRIGHTWATER,
    added_by: 'Tess Marsh',
  },
  {
    id: 33,
    type: 'note',
    kind: 'became_customer',
    description: 'Maya Chen is now a customer',
    occurred_at: '2026-11-28T11:45:00',
    record: MAYA,
    added_by: null,
  },
];

/** A dashboard with a bit of everything, as GET /api/dashboard sends it. */
export function dashboardReply(): DashboardReply {
  return {
    open: {
      count: 12,
      value: 486_200,
      expected: 201_350,
      by_stage: [
        { stage: 'new', count: 4, value: 120_000 },
        { stage: 'qualified', count: 1, value: 96_200 },
        { stage: 'proposal', count: 0, value: 0 },
        { stage: 'negotiation', count: 7, value: 270_000 },
      ],
    },
    won_this_month: { count: 1, revenue: 15_000 },
    won_last_month: { count: 5, revenue: 70_000 },
    won_12_months: { count: 38, revenue: 557_650 },
    months: MONTHS,
    funnel: FUNNEL,
    follow_ups: { overdue: OVERDUE, upcoming: UPCOMING },
    recent: RECENT,
  };
}

/** The dashboard with no data at all (DB8): 12 months at zero, and nothing else. */
export function emptyDashboardReply(): DashboardReply {
  return {
    open: {
      count: 0,
      value: 0,
      expected: 0,
      by_stage: (['new', 'qualified', 'proposal', 'negotiation'] as const).map((stage) => ({
        stage,
        count: 0,
        value: 0,
      })),
    },
    won_this_month: { count: 0, revenue: 0 },
    won_last_month: { count: 0, revenue: 0 },
    won_12_months: { count: 0, revenue: 0 },
    months: MONTHS.map(({ month }) => ({ month, revenue: 0, deals: 0 })),
    funnel: FUNNEL.map(({ stage }) => ({ stage, count: 0, value: 0, share: null })),
    follow_ups: { overdue: [], upcoming: [] },
    recent: [],
  };
}

type Routes = Parameters<typeof fakeApi>[0];

/**
 * The dashboard, with its messages, once its figures have arrived. Other routes, or another
 * answer for GET /api/dashboard, can be given. Returns the requests made, a user and the query client.
 */
export async function showDashboard(reply: DashboardReply = dashboardReply(), routes: Routes = {}) {
  const requests = fakeApi({ 'GET /api/dashboard': reply, ...routes });
  const user = userEvent.setup({ delay: null });
  const { client } = renderWithApp(
    <>
      <Dashboard />
      <Messages />
    </>,
  );
  await screen.findByRole('heading', { name: 'Recent activity' });
  return { requests, user, client };
}
