import type { ReactNode } from 'react';
import s from './PageHeader.module.css';

type Props = { title: ReactNode; children?: ReactNode; className?: string };

/** The page title at the top left, with anything that sits beside it on the right. */
export function PageHeader({ title, children, className }: Props) {
  return (
    <header className={className ? `${s.head} ${className}` : s.head}>
      <h1 className={s.title}>{title}</h1>
      {children}
    </header>
  );
}
