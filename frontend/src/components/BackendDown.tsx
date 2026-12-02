import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { PowerOff } from 'lucide-react';
import { backendAnswers } from '../api/client';
import { useBackendStatus } from '../lib/useBackendStatus';
import { Mark } from './Mark';
import s from './BackendDown.module.css';

/**
 * When the backend can't be reached, this covers the page: Accountable has stopped, and how to
 * start it again (SH5). It checks every 3 seconds and goes once the backend answers.
 */
export function BackendDown() {
  const qc = useQueryClient();
  const onBack = useCallback(() => void qc.invalidateQueries(), [qc]);
  const down = useBackendStatus(backendAnswers, onBack);
  if (!down) return null;
  return (
    <div
      className={s.cover}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="backend-down-title"
      aria-describedby="backend-down-body"
    >
      <div className={s.card}>
        <div className={s.icons}>
          <Mark size={36} />
          <span className={s.off}>
            <PowerOff size={18} aria-hidden="true" />
          </span>
        </div>
        <h1 id="backend-down-title" className={s.title}>
          Accountable has stopped
        </h1>
        <div id="backend-down-body" className={s.body}>
          <p>Your data is safe. To carry on, start Accountable again from the terminal:</p>
          <code className={s.command}>npm run dev</code>
          <p className={s.waiting}>This page reconnects by itself once it's running.</p>
        </div>
      </div>
    </div>
  );
}
