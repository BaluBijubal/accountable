import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { countTicks, moneyTicks } from './ChartTooltip';
import { fixTheClock, giveChartsRoom, showDashboard } from '../../test/dashboard';

fixTheClock();
giveChartsRoom();

const revenueChart = () => screen.getByRole('img', { name: /^Revenue won each month/ });
const dealsChart = () => screen.getByRole('img', { name: /^Deals won each month/ });

/** Moves the mouse over a chart, level with the month on its axis named `month`. */
function hoverMonth(chart: HTMLElement, month: string) {
  const tick = within(chart).getByText(month);
  fireEvent.mouseMove(chart.querySelector('svg')!, { clientX: Number(tick.getAttribute('x')), clientY: 100 });
}

describe('the monthly charts tooltip (DB3)', () => {
  it("shows a month's revenue and deals won in both charts, hovering over the revenue chart", async () => {
    await showDashboard();
    hoverMonth(revenueChart(), 'Jun');
    for (const chart of [revenueChart(), dealsChart()]) {
      await waitFor(() => expect(within(chart).getByText('June 2026')).toBeInTheDocument());
      expect(within(chart).getByText('$121,450 won in 7 deals')).toBeInTheDocument();
    }
  });

  it('shows the same month in both charts, hovering over the deals chart', async () => {
    await showDashboard();
    hoverMonth(dealsChart(), 'S');
    for (const chart of [revenueChart(), dealsChart()]) {
      await waitFor(() => expect(within(chart).getByText('September 2026')).toBeInTheDocument());
      expect(within(chart).getByText('$80,000 won in 7 deals')).toBeInTheDocument();
    }
  });

  it('says this month is so far, with one deal in the singular', async () => {
    await showDashboard();
    hoverMonth(revenueChart(), 'Dec');
    await waitFor(() => expect(within(revenueChart()).getByText('December 2026, so far')).toBeInTheDocument());
    expect(within(revenueChart()).getByText('$15,000 won in 1 deal')).toBeInTheDocument();
  });

  it('goes when the mouse leaves the chart', async () => {
    await showDashboard();
    hoverMonth(revenueChart(), 'Apr');
    await waitFor(() => expect(within(revenueChart()).getByText('April 2026')).toBeInTheDocument());
    fireEvent.mouseLeave(revenueChart().querySelector('svg')!);
    await waitFor(() => expect(screen.queryByText('April 2026')).not.toBeInTheDocument());
  });
});

describe('the axis steps', () => {
  it('splits money into three round steps above zero', () => {
    expect(moneyTicks(121_450)).toEqual([0, 50_000, 100_000, 150_000]);
    expect(moneyTicks(2_900)).toEqual([0, 1_000, 2_000, 3_000]);
    expect(moneyTicks(0)).toEqual([0, 1_000, 2_000, 3_000]);
  });

  it('still reaches the best month above $15M, in three even steps', () => {
    expect(moneyTicks(20_000_000)).toEqual([0, 6_666_667, 13_333_334, 20_000_001]);
  });

  it('counts deals in whole numbers, from 0 to at least 4', () => {
    expect(countTicks(0)).toEqual([0, 1, 2, 3, 4]);
    expect(countTicks(5)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('counts in larger steps for more deals, always reaching the best month', () => {
    expect(countTicks(7)).toEqual([0, 2, 4, 6, 8]);
    expect(countTicks(10)).toEqual([0, 3, 6, 9, 12]);
  });
});
