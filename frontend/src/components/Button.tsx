import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';
import s from './Button.module.css';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  icon?: ReactNode;
  size?: 'md' | 'sm';
};

/** Main buttons are Sea Green with Midnight text; Delete is Raspberry with white text. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', icon, size = 'md', className, children, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={[s.button, s[variant], size === 'sm' ? s.sm : '', className].filter(Boolean).join(' ')}
      {...props}
    >
      {icon}
      {children}
    </button>
  );
});

export function ButtonLink({
  variant = 'secondary',
  icon,
  children,
  className,
  ...props
}: LinkProps & { variant?: Variant; icon?: ReactNode }) {
  return (
    <Link className={[s.button, s[variant], className].filter(Boolean).join(' ')} {...props}>
      {icon}
      {children}
    </Link>
  );
}

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { label: string; tone?: 'plain' | 'danger' | 'light' };

/**
 * A square button with an icon, and its name as its accessible name and as a tooltip. The tooltip
 * is plain CSS: a table page has 50 of these buttons, and a component tooltip on each made the
 * table slow to redraw.
 */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, tone = 'plain', className, children, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      data-tip={label}
      className={[s.iconButton, s[`tone-${tone}`], className].filter(Boolean).join(' ')}
      {...props}
    >
      {children}
    </button>
  );
});
