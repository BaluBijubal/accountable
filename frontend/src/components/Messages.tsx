/**
 * Short messages: mockup 4's pill in the panel color with a Sea Green tick, centred at the bottom of the page
 * and clear of the rail. A message goes after a few seconds, or stays until it's closed if it
 * offers Undo.
 */
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Check, CircleAlert, X } from 'lucide-react';
import { Toaster, toast } from 'sonner';
import s from './Messages.module.css';

type Options = {
  /** A link to the record, such as the new deal (FM8). */
  link?: { to: string; label: string };
  /** Offer Undo; the message then stays until it's closed. */
  undo?: () => void;
  tone?: 'done' | 'error';
};

function Message({ id, text, link, undo, tone = 'done' }: Options & { id: string | number; text: ReactNode }) {
  return (
    <div className={s.message} data-tone={tone}>
      <span className={s.icon} aria-hidden="true">
        {tone === 'error' ? <CircleAlert size={16} /> : <Check size={15} strokeWidth={2.5} />}
      </span>
      <span className={s.text}>{text}</span>
      {link && (
        <Link className={s.action} to={link.to} onClick={() => toast.dismiss(id)}>
          {link.label}
        </Link>
      )}
      {undo && (
        <button
          type="button"
          className={s.action}
          onClick={() => {
            toast.dismiss(id);
            undo();
          }}
        >
          Undo
        </button>
      )}
      {(undo || tone === 'error') && (
        <button type="button" className={s.close} aria-label="Close message" onClick={() => toast.dismiss(id)}>
          <X size={15} />
        </button>
      )}
    </div>
  );
}

type Text = ReactNode | { title: string; detail?: string };

function render(text: Text): ReactNode {
  if (text && typeof text === 'object' && 'title' in text) {
    return (
      <>
        <b>{text.title}</b>
        {text.detail ? ` ${text.detail}` : ''}
      </>
    );
  }
  return text as ReactNode;
}

export function say(text: Text, options: Options = {}) {
  const lasts = options.undo ? Infinity : options.tone === 'error' ? 8000 : 4500;
  return toast.custom((id) => <Message id={id} text={render(text)} {...options} />, { duration: lasts });
}

export function sayError(text: Text) {
  return say(text, { tone: 'error' });
}

export function Messages() {
  return (
    <Toaster
      position="bottom-center"
      offset={28}
      className={s.toaster}
      toastOptions={{ unstyled: true, className: s.slot }}
      gap={10}
    />
  );
}
