import { useId, type HTMLAttributes, type ReactNode } from 'react';
import s from './Panel.module.css';

type Props = Omit<HTMLAttributes<HTMLElement>, 'title'> & {
  title?: ReactNode;
  /** Small text or controls on the right of the title. */
  aside?: ReactNode;
  as?: 'section' | 'div' | 'aside';
};

/** A white panel with 16px corners and no outline, on the page background. */
export function Panel({ title, aside, as: Tag = 'section', className, children, ...props }: Props) {
  // A titled panel is a named region, so screen readers can jump to it by its title.
  const titleId = useId();
  return (
    <Tag
      className={className ? `${s.panel} ${className}` : s.panel}
      aria-labelledby={title ? titleId : undefined}
      {...props}
    >
      {(title || aside) && (
        <header className={s.head}>
          {title && (
            <h2 className={s.title} id={titleId}>
              {title}
            </h2>
          )}
          {aside && <div className={s.aside}>{aside}</div>}
        </header>
      )}
      {children}
    </Tag>
  );
}
