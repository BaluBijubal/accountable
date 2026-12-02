import type { StatusCounts } from '../api/types';
import { count } from '../lib/format';
import { STATUS, STATUSES } from '../lib/stages';
import s from './Table.module.css';

type Props = { value: string; counts: StatusCounts | undefined; onChange: (status: string) => void };

/** All, Lead, Qualified and Customer, each with its count for the current search (TB6). */
export function StatusFilter({ value, counts, onChange }: Props) {
  const options = [
    { key: '', name: 'All', n: counts?.all },
    ...STATUSES.map((st) => ({ key: st, name: STATUS[st].name, n: counts?.[st] })),
  ];
  return (
    <div className={s.filter} role="radiogroup" aria-label="Status">
      {options.map((option) => (
        <button
          key={option.key || 'all'}
          type="button"
          role="radio"
          aria-checked={value === option.key}
          className={s.filterOption}
          onClick={() => onChange(option.key)}
        >
          {option.key && (
            <i
              className={s.filterDot}
              style={{ background: STATUS[option.key as keyof typeof STATUS].color }}
              aria-hidden="true"
            />
          )}
          {option.name}
          <span className={s.filterCount}>{option.n === undefined ? '' : count(option.n)}</span>
        </button>
      ))}
    </div>
  );
}
