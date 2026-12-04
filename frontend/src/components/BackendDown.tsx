import { useCallback, useId, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CloudOff, PowerOff, type LucideIcon } from 'lucide-react';
import { backendAnswers } from '../api/client';
import { useBackendStatus } from '../lib/useBackendStatus';
import { Mark } from './Mark';
import s from './BackendDown.module.css';

const WORDS = {
  local: {
    title: 'Accountable has stopped',
    body: (
      <>
        <p>Your data is safe. To carry on, start Accountable again from the terminal:</p>
        <code className={s.command}>npm run dev</code>
        <p className={s.waiting}>This page reconnects by itself once it's running.</p>
      </>
    ),
  },
  built: {
    title: "Accountable can't be reached",
    body: (
      <>
        <p>Your data is safe. Check your internet connection.</p>
        <p className={s.waiting}>This page reconnects by itself once Accountable answers.</p>
      </>
    ),
  },
};

/** A card over the whole page, with Accountable's mark and what's out of reach in its corner. */
function Cover({ title, icon: Icon, children }: { title: string; icon: LucideIcon; children: ReactNode }) {
  const id = useId();
  return (
    <div
      className={s.cover}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-body`}
    >
      <div className={s.card}>
        <div className={s.icons}>
          <Mark size={36} />
          <span className={s.off}>
            <Icon size={18} aria-hidden="true" />
          </span>
        </div>
        <h1 id={`${id}-title`} className={s.title}>
          {title}
        </h1>
        <div id={`${id}-body`} className={s.body}>
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * When the backend can't be reached, this covers the page (SH5). Under `npm run dev` it says
 * Accountable has stopped and how to start it again; in the built app, to check the internet
 * connection. It checks every 3 seconds and goes once the backend answers.
 */
export function BackendDown({ local = import.meta.env.DEV }: { local?: boolean }) {
  const qc = useQueryClient();
  const onBack = useCallback(() => void qc.invalidateQueries(), [qc]);
  const down = useBackendStatus(backendAnswers, onBack);
  if (!down) return null;
  const words = local ? WORDS.local : WORDS.built;
  return (
    <Cover title={words.title} icon={PowerOff}>
      {words.body}
    </Cover>
  );
}

/**
 * In the built app, when Accountable opens with a session from an earlier visit whose token ran
 * out and Supabase doesn't answer to renew it, this covers the page in place of the sign-in
 * screen, since the person is still signed in (concern 20). The session asks again every few
 * seconds, and this goes once Supabase answers.
 */
export function SignInServiceDown() {
  return (
    <Cover title="Accountable can't reach its sign-in service" icon={CloudOff}>
      <p>You're still signed in, and your data is safe. Check your internet connection.</p>
      <p className={s.waiting}>This page carries on by itself once the sign-in service answers.</p>
    </Cover>
  );
}
