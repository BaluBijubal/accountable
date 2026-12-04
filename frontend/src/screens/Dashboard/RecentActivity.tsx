/** Recent activity (DB6): the 10 latest entries up to now, automatic ones included, each linking to its record. */
import type { RecentActivity as Entry } from '../../api/types';
import { Dot } from '../../components/Dot';
import { EmptyState } from '../../components/EmptyState';
import { Panel } from '../../components/Panel';
import { EntryIcon, WhereLogged } from '../../components/Timeline';
import { dateTime, personName } from '../../lib/format';
import s from './Dashboard.module.css';

export function RecentActivity({ entries }: { entries: Entry[] }) {
  return (
    <Panel title="Recent activity" aside="Newest first">
      {entries.length === 0 ? (
        <EmptyState
          compact
          title="No activity yet"
          body="Notes, calls, emails and stage changes show here as they happen."
        />
      ) : (
        <ol className={s.acts}>
          {entries.map((entry) => (
            <li key={entry.id} className={s.act}>
              <EntryIcon entry={entry} />
              <div className={s.actBody}>
                <p className={s.actText}>{entry.description}</p>
                <WhereLogged record={entry.record} />
              </div>
              <p className={s.actWhen}>
                <time dateTime={entry.occurred_at}>{dateTime(entry.occurred_at)}</time>{' '}
                <span className={s.actBy}>
                  <Dot /> {personName(entry.added_by)}
                </span>
              </p>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
