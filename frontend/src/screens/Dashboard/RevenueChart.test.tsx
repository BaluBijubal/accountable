import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { emptyDashboardReply, fixTheClock, giveChartsRoom, showDashboard } from '../../test/dashboard';

fixTheClock();
giveChartsRoom();

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const revenueChart = () => screen.getByRole('img', { name: /^Revenue won each month/ });
const across = (element: Element) => Number(element.getAttribute('x'));
const monthOnAxis = (month: string) => across(within(revenueChart()).getByText(month));

describe('the revenue chart (DB2)', () => {
  it("tells screen readers each month's revenue won", async () => {
    await showDashboard();
    expect(revenueChart()).toHaveAccessibleName(
      'Revenue won each month, last 12 months. January 2026: $40,000. February 2026: $25,000. ' +
        'March 2026: $0. April 2026: $61,200. May 2026: $30,000. June 2026: $121,450. July 2026: $50,000. ' +
        'August 2026: $45,000. September 2026: $80,000. October 2026: $20,000. November 2026: $70,000. ' +
        'December 2026: $15,000.',
    );
  });

  it('names the 12 months along the bottom, ending with this one, and shortens money on the side', async () => {
    await showDashboard();
    const chart = within(revenueChart());
    const months = MONTH_NAMES.map((month) => chart.getByText(month));
    expect(months.map(across)).toEqual([...months.map(across)].sort((a, b) => a - b));
    for (const step of ['$0', '$50K', '$100K', '$150K']) expect(chart.getByText(step)).toBeInTheDocument();
  });

  it('writes the exact value above the best month only', async () => {
    await showDashboard();
    expect(across(within(revenueChart()).getByText('$121,450'))).toBeCloseTo(monthOnAxis('Jun'));
    expect(within(revenueChart()).queryByText('$80,000')).not.toBeInTheDocument();
    expect(within(revenueChart()).queryByText('$15,000')).not.toBeInTheDocument();
  });

  it('marks this month So far, as it is not over', async () => {
    await showDashboard();
    expect(across(within(revenueChart()).getByText('So far'))).toBeCloseTo(monthOnAxis('Dec'));
  });

  it("stripes this month's bar and draws the others solid", async () => {
    await showDashboard();
    const bars = Array.from(revenueChart().querySelectorAll('path[fill]'));
    const striped = bars.filter((bar) => bar.getAttribute('fill')!.startsWith('url('));
    expect(bars).toHaveLength(11); // March won nothing, so it has no bar.
    expect(striped).toHaveLength(1);
    const middle = across(striped[0]) + Number(striped[0].getAttribute('width')) / 2;
    expect(middle).toBeCloseTo(monthOnAxis('Dec'));
  });

  it('draws 12 months at zero, with no value on any, when nothing has been won (DB8)', async () => {
    await showDashboard(emptyDashboardReply());
    const description = revenueChart().getAttribute('aria-label')!;
    expect(description.match(/\w+ 2026: \$0\./g)).toHaveLength(12);
    for (const month of MONTH_NAMES) expect(within(revenueChart()).getByText(month)).toBeInTheDocument();
    // Only the axis says $0.
    expect(within(revenueChart()).getAllByText('$0')).toHaveLength(1);
  });
});
