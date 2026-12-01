/**
 * The dashboard, the landing page: how sales are going at a glance (DB1 to DB8). Every figure
 * comes from GET /api/dashboard and changes without a reload after any change anywhere.
 */
import { useDashboard } from '../../api/dashboard';
import type { MonthFigures } from '../../api/types';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { Panel } from '../../components/Panel';
import { fullDate, monthName, today } from '../../lib/format';
import type { MonthPoint } from './ChartTooltip';
import { DealsWonChart } from './DealsWonChart';
import { FollowUps } from './FollowUps';
import { Funnel } from './Funnel';
import { HeadlinePanels } from './HeadlinePanels';
import { RecentActivity } from './RecentActivity';
import { RevenueChart } from './RevenueChart';
import s from './Dashboard.module.css';

function toPoints(months: MonthFigures[]): MonthPoint[] {
  const last = months.length - 1;
  return months.map((m, i) => ({
    month: m.month,
    label: monthName(m.month),
    letter: monthName(m.month, 'letter'),
    long: monthName(m.month, 'long'),
    revenue: m.revenue,
    deals: m.deals,
    current: i === last,
    // The line is solid up to last month, and dashed from last month to this one.
    solid: i < last ? m.deals : null,
    dashed: i >= last - 1 ? m.deals : null,
  }));
}

export function Dashboard() {
  const dashboard = useDashboard();
  const data = dashboard.data;

  return (
    <>
      <PageHeader title="Dashboard">
        <p className={s.dateline}>{fullDate(today())}</p>
      </PageHeader>
      {dashboard.isError && !data ? (
        <EmptyState title="Couldn't load the dashboard" body="Check that Accountable is still running, then refresh the page." />
      ) : !data ? null : (
        <div className={s.dashboard}>
          <HeadlinePanels data={data} />
          <section className={s.charts}>
            <Panel title="Revenue won" aside="Each month, last 12 months">
              <RevenueChart data={toPoints(data.months)} />
            </Panel>
            <Panel title="Deals won" aside="Each month">
              <DealsWonChart data={toPoints(data.months)} />
            </Panel>
          </section>
          <section className={s.lower}>
            <Panel title="Sales funnel" aside="Deals created in the last 12 months" className={s.funnelPanel}>
              <Funnel stages={data.funnel} />
            </Panel>
            <FollowUps followUps={data.follow_ups} />
          </section>
          <RecentActivity entries={data.recent} />
        </div>
      )}
    </>
  );
}
