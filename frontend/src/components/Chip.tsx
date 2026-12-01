import type { ReactNode } from 'react';
import type { Stage, Status } from '../api/types';
import { STAGE, STATUS } from '../lib/stages';
import s from './Chip.module.css';

/** A light tint of the stage's color, with Midnight text and a solid dot. The name carries the meaning. */
export function StageChip({ stage }: { stage: Stage }) {
  const info = STAGE[stage];
  return (
    <span className={s.chip} style={{ background: info.tint }}>
      <i className={s.dot} style={{ background: info.color }} aria-hidden="true" />
      {info.name}
    </span>
  );
}

export function StatusChip({ status }: { status: Status }) {
  const info = STATUS[status];
  return (
    <span className={s.chip} style={{ background: info.tint }}>
      <i className={s.dot} style={{ background: info.color }} aria-hidden="true" />
      {info.name}
    </span>
  );
}

/** Solid Raspberry with white text, so a late deal stands out (TB7, PL2). */
export function LateChip() {
  return <span className={s.late}>Late</span>;
}

export function Chip({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'alert' }) {
  return <span className={tone === 'alert' ? s.alertCount : s.count}>{children}</span>;
}
