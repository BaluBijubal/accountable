import type { ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { count } from '../lib/format';
import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { PageHeader } from './PageHeader';
import { Pager } from './Pager';
import { SearchBox } from './SearchBox';
import s from './Table.module.css';

type Props = {
  title: string;
  /** "deals", for the empty states. */
  noun: string;
  total: number | undefined;
  page: number;
  pageSize: number;
  onPage: (page: number) => void;
  q: string;
  onSearch: (q: string) => void;
  searchLabel: string;
  filter?: ReactNode;
  addLabel: string;
  onAdd: () => void;
  /** No records at all, or none for the chosen filter. */
  emptyTitle?: string;
  loading: boolean;
  error?: boolean;
  children: ReactNode;
};

/** The title with a count, then search, the filter and Add on one line, the table, and the pager (TB1 to TB8). */
export function TableScreen(props: Props) {
  const { title, noun, total, q, loading, error } = props;
  const empty = !loading && total === 0;
  return (
    <>
      <PageHeader
        title={
          <>
            {title}
            {total !== undefined && <span className={s.count}> · {count(total)}</span>}
          </>
        }
      />
      <div className={s.toolbar}>
        <SearchBox value={q} onChange={props.onSearch} label={props.searchLabel} placeholder={`Search ${noun}`} />
        {props.filter}
        <Button variant="primary" icon={<Plus size={16} aria-hidden="true" />} onClick={props.onAdd}>
          {props.addLabel}
        </Button>
      </div>
      {error ? (
        <EmptyState
          title={`Couldn't load the ${noun}`}
          body="Check that Accountable is still running, then refresh the page."
        />
      ) : empty && q ? (
        <EmptyState title={`No ${noun} match "${q}"`} body="Try a shorter search, or check the spelling.">
          <Button onClick={() => props.onSearch('')}>Clear search</Button>
        </EmptyState>
      ) : empty ? (
        <EmptyState title={props.emptyTitle ?? `No ${noun} yet`}>
          <Button variant="primary" icon={<Plus size={16} aria-hidden="true" />} onClick={props.onAdd}>
            {props.addLabel}
          </Button>
        </EmptyState>
      ) : (
        <>
          <div className={s.panel}>{props.children}</div>
          {total !== undefined && (
            <Pager page={props.page} total={total} pageSize={props.pageSize} onPage={props.onPage} />
          )}
        </>
      )}
    </>
  );
}
