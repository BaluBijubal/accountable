/**
 * Follow-ups (DB5), in two groups: Overdue, oldest first, and Next 7 days, soonest first. Each has
 * a tick box, its description, a link to its contact or deal, and its due date. Ticking one shows
 * a message with Undo (AC5). The list scrolls inside its panel.
 */
import { useTickFollowUp } from '../../api/activities';
import type { Dashboard, FollowUp } from '../../api/types';
import { Chip } from '../../components/Chip';
import { EmptyState } from '../../components/EmptyState';
import { Panel } from '../../components/Panel';
import { WhereLogged } from '../../components/Timeline';
import { followUpLabel } from '../../lib/format';
import s from './Dashboard.module.css';

function Row({ item, overdue, onTick }: { item: FollowUp; overdue: boolean; onTick: (item: FollowUp) => void }) {
  return (
    <li className={overdue ? `${s.fu} ${s.isOverdue}` : s.fu}>
      <input
        type="checkbox"
        className={s.fuTick}
        checked={false}
        disabled={item.id < 0}
        onChange={() => onTick(item)}
        aria-label={`Mark done: ${item.description}`}
      />
      <div className={s.fuBody}>
        <div className={s.fuText}>{item.description}</div>
        <WhereLogged record={item.record} />
      </div>
      <div className={s.fuDue}>{followUpLabel(item.follow_up_date)}</div>
    </li>
  );
}

export function FollowUps({ followUps }: { followUps: Dashboard['follow_ups'] }) {
  const tick = useTickFollowUp();
  const { overdue, upcoming } = followUps;
  const onTick = (item: FollowUp) => tick.mutate({ id: item.id, done: true, description: item.description });
  return (
    <Panel
      title="Follow-ups"
      aside={
        <span className={s.chips}>
          {overdue.length > 0 && <Chip tone="alert">{overdue.length} overdue</Chip>}
          <Chip>{upcoming.length} in the next 7 days</Chip>
        </span>
      }
    >
      {overdue.length === 0 && upcoming.length === 0 ? (
        <EmptyState
          compact
          title="No follow-ups due"
          body="Follow-ups due in the next 7 days, and any overdue, show here."
        />
      ) : (
        <div className={s.scroll}>
          {overdue.length > 0 && (
            <>
              <h3 className={`${s.group} ${s.groupAlert}`}>Overdue</h3>
              <ul className={s.fus}>
                {overdue.map((item) => (
                  <Row key={item.id} item={item} overdue onTick={onTick} />
                ))}
              </ul>
            </>
          )}
          <h3 className={s.group}>Next 7 days</h3>
          {upcoming.length === 0 ? (
            <p className={s.none}>Nothing due in the next 7 days.</p>
          ) : (
            <ul className={s.fus}>
              {upcoming.map((item) => (
                <Row key={item.id} item={item} overdue={false} onTick={onTick} />
              ))}
            </ul>
          )}
        </div>
      )}
    </Panel>
  );
}
