import type { ReactNode } from 'react';
import s from './Form.module.css';

type Props = {
  label: string;
  htmlFor: string;
  required?: boolean;
  error?: string;
  hint?: ReactNode;
  children: ReactNode;
  wide?: boolean;
};

/** A labelled field. Required fields are marked, and a failed check shows beside the field (FM1). */
export function Field({ label, htmlFor, required, error, hint, children, wide }: Props) {
  return (
    <div className={wide ? `${s.field} ${s.wide}` : s.field}>
      <label htmlFor={htmlFor} className={s.label}>
        {label}
        {required && (
          <span className={s.required} title="Required">
            {' '}
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className={s.error} role="alert">
          {error}
        </p>
      ) : (
        hint && <p className={s.hint}>{hint}</p>
      )}
    </div>
  );
}

/** Props that tie an input to its field's error message. */
export function described(id: string, error?: string) {
  return { id, 'aria-invalid': error ? true : undefined, 'aria-describedby': error ? `${id}-error` : undefined };
}

export { s as formStyles };
