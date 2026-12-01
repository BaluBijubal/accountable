import { Link } from 'react-router';
import type { Ref } from '../api/types';
import s from './Table.module.css';

/** A linked record's name, which opens its page, or "No organization" when the link was cleared (TB7). */
export function RecordLink({ to, record, none }: { to: string; record: Ref | null; none: string }) {
  if (!record) return <span className={s.none}>{none}</span>;
  if (record.id < 0) return <span>{record.name}</span>;
  return (
    <Link className={s.link} to={`${to}/${record.id}`}>
      {record.name}
    </Link>
  );
}

/** A website is a link only if it starts with http:// or https://, and it opens in a new tab. */
export function Website({ url }: { url: string | null }) {
  if (!url) return <span className={s.none}>None</span>;
  if (!/^https?:\/\//i.test(url)) return <span>{url}</span>;
  return (
    <a className={s.link} href={url} target="_blank" rel="noopener noreferrer">
      {url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '')}
    </a>
  );
}
