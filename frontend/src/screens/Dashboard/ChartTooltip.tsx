/**
 * The --inverse tooltip both monthly charts share: hovering over a month in either chart shows
 * that month's revenue won and deals won (DB3). The charts are synced, so both mark the month.
 */
import type { ReactNode } from 'react';
import { money, plural } from '../../lib/format';
import s from './Dashboard.module.css';

export type MonthPoint = {
  month: string;
  label: string;
  letter: string;
  long: string;
  revenue: number;
  deals: number;
  current: boolean;
  /** The line chart draws the finished months solid and the line to this month dashed. */
  solid: number | null;
  dashed: number | null;
};

type Props = { active?: boolean; payload?: readonly { payload?: unknown }[] };

export function ChartTooltip({ active, payload }: Props): ReactNode {
  const point = payload?.[0]?.payload as MonthPoint | undefined;
  if (!active || !point) return null;
  return (
    <div className={s.tooltip}>
      <b>
        {point.long}
        {point.current ? ', so far' : ''}
      </b>
      <span>
        {money(point.revenue)} won in {plural(point.deals, 'deal', 'deals')}
      </span>
    </div>
  );
}

export const AXIS_TICK = { fill: 'var(--ink-muted)', fontSize: 11, fontFamily: 'JetBrains Mono' };
export const MONTH_TICK = { fill: 'var(--ink-muted)', fontSize: 12, fontFamily: 'Instrument Sans' };

/** Round axis steps: 3 steps for money (0, $50K, $100K, $150K), whole numbers for counts. */
export function moneyTicks(max: number): number[] {
  const steps = [
    1_000, 2_500, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000, 2_500_000, 5_000_000,
  ];
  const step = steps.find((s) => s * 3 >= max) ?? Math.ceil(max / 3);
  return [0, step, step * 2, step * 3];
}

export function countTicks(max: number): number[] {
  const top = Math.max(4, max + 1);
  const step = top <= 6 ? 1 : Math.ceil(top / 5);
  const ticks: number[] = [];
  for (let n = 0; n <= top; n += step) ticks.push(n);
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}
