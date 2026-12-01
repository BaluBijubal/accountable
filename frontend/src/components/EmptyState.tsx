import type { ReactNode } from 'react';
import s from './EmptyState.module.css';

type Props = { title: string; body?: ReactNode; children?: ReactNode; compact?: boolean };

/** A calm message where data would be, with the action that fixes it. */
export function EmptyState({ title, body, children, compact }: Props) {
  return (
    <div className={compact ? `${s.empty} ${s.compact}` : s.empty}>
      <h2 className={s.title}>{title}</h2>
      {body && <p className={s.body}>{body}</p>}
      {children && <div className={s.actions}>{children}</div>}
    </div>
  );
}
