/** The four headline panels (DB1): open pipeline, expected revenue, won this month, won in the last 12 months. */
import type { Dashboard } from '../../api/types';
import { Panel } from '../../components/Panel';
import { money, plural } from '../../lib/format';
import { PipelineBand } from './PipelineBand';
import s from './Dashboard.module.css';

export function HeadlinePanels({ data }: { data: Dashboard }) {
  const { open, won_this_month: month, won_last_month: last, won_12_months: year } = data;
  return (
    <section className={s.kpis} aria-label="Headline figures">
      <Panel as="div" className={s.kpi}>
        <h2 className={s.kpiLabel}>Open pipeline</h2>
        <div className={s.figRow}>
          <span className={s.fig}>{money(open.value)}</span>
          <span className={s.note}>{plural(open.count, 'open deal', 'open deals')}</span>
        </div>
        <PipelineBand open={open} />
      </Panel>
      <Panel as="div" className={s.kpi}>
        <h2 className={s.kpiLabel}>Expected revenue</h2>
        <span className={s.fig}>{money(open.expected)}</span>
        <p className={s.note}>Open deals, value times probability</p>
      </Panel>
      <Panel as="div" className={s.kpi}>
        <h2 className={s.kpiLabel}>Won this month</h2>
        <span className={s.fig}>{money(month.revenue)}</span>
        <p className={s.note}>
          {plural(month.count, 'deal', 'deals')}. Last month <b>{money(last.revenue)}</b> from{' '}
          {plural(last.count, 'deal', 'deals')}
        </p>
      </Panel>
      <Panel as="div" className={s.kpi}>
        <h2 className={s.kpiLabel}>Won in the last 12 months</h2>
        <span className={s.fig}>{money(year.revenue)}</span>
        <p className={s.note}>{plural(year.count, 'deal', 'deals')}</p>
      </Panel>
    </section>
  );
}
