import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  MONTHS,
  dashboardReply,
  emptyDashboardReply,
  fixTheClock,
  giveChartsRoom,
  showDashboard,
} from '../../test/dashboard';

fixTheClock();
giveChartsRoom();

const dealsChart = () => screen.getByRole('img', { name: /^Deals won each month/ });
const across = (element: Element) => Number(element.getAttribute('x') ?? element.getAttribute('cx'));
const monthOnAxis = (letter: string) => across(within(dealsChart()).getByText(letter));

describe('the deals won chart (DB3)', () => {
  it('tells screen readers how many deals were won each month', async () => {
    await showDashboard();
    expect(dealsChart()).toHaveAccessibleName(
      'Deals won each month, last 12 months. January 2026: 3. February 2026: 2. March 2026: 0. ' +
        'April 2026: 4. May 2026: 2. June 2026: 7. July 2026: 3. August 2026: 3. September 2026: 7. ' +
        'October 2026: 1. November 2026: 5. December 2026: 1.',
    );
  });

  it('names the months with single letters, and counts deals in whole numbers', async () => {
    await showDashboard();
    const chart = within(dealsChart());
    const letters = chart.getAllByText(/^[A-Z]$/).map((month) => month.textContent);
    expect(letters.join('')).toBe('JFMAMJJASOND');
    for (const step of ['0', '2', '4', '6', '8']) expect(chart.getByText(step)).toBeInTheDocument();
  });

  it('writes the count above the best finished month, the latest of two that tie', async () => {
    await showDashboard();
    const counts = within(dealsChart()).getAllByText('7');
    expect(counts).toHaveLength(1);
    expect(across(counts[0])).toBeCloseTo(monthOnAxis('S'));
  });

  it('never counts this month as the best, as it is not over', async () => {
    const months = MONTHS.map((m) => (m.month === '2026-12' ? { ...m, deals: 9 } : m));
    await showDashboard({ ...dashboardReply(), months });
    expect(within(dealsChart()).queryByText('9')).not.toBeInTheDocument();
    expect(across(within(dealsChart()).getByText('7'))).toBeCloseTo(monthOnAxis('S'));
  });

  it("draws this month's dot hollow, at the end of a dashed line", async () => {
    await showDashboard();
    const hollow = Array.from(dealsChart().querySelectorAll('circle')).filter(
      (dot) => dot.getAttribute('fill') === 'var(--panel)',
    );
    expect(hollow).toHaveLength(1);
    expect(across(hollow[0])).toBeCloseTo(monthOnAxis('D'));
    expect(dealsChart().querySelector('path[stroke-dasharray]')).toBeInTheDocument();
  });

  it('draws 12 months at zero, with no count on any, when nothing has been won (DB8)', async () => {
    await showDashboard(emptyDashboardReply());
    const description = dealsChart().getAttribute('aria-label')!;
    expect(description.match(/\w+ 2026: 0\./g)).toHaveLength(12);
    expect(within(dealsChart()).getAllByText(/^[A-Z]$/)).toHaveLength(12);
    // Only the axis says 0.
    expect(within(dealsChart()).getAllByText('0')).toHaveLength(1);
  });
});
