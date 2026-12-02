/**
 * The open pipeline split across the four open stages, with a 2px gap in the panel color between the parts,
 * and a two-by-two legend that names each one with its value (DB1).
 */
import type { Dashboard } from '../../api/types';
import { Tooltip } from '../../components/Tooltip';
import { money, plural } from '../../lib/format';
import { STAGE } from '../../lib/stages';
import s from './Dashboard.module.css';

export function PipelineBand({ open }: { open: Dashboard['open'] }) {
  const parts = open.by_stage.filter((p) => p.value > 0);
  return (
    <>
      <div className={s.band} role="group" aria-label="The open pipeline by stage">
        {parts.length === 0 && <span className={s.bandEmpty} />}
        {parts.map((p) => (
          <Tooltip
            key={p.stage}
            label={`${STAGE[p.stage].name}: ${money(p.value)} in ${plural(p.count, 'deal', 'deals')}`}
          >
            <span
              className={s.bandPart}
              style={{ flexGrow: p.value, background: STAGE[p.stage].color }}
              role="img"
              aria-label={`${STAGE[p.stage].name}: ${money(p.value)} in ${plural(p.count, 'deal', 'deals')}`}
            />
          </Tooltip>
        ))}
      </div>
      <ul className={s.legend}>
        {open.by_stage.map((p) => (
          <li key={p.stage}>
            <i style={{ background: STAGE[p.stage].color }} aria-hidden="true" />
            {STAGE[p.stage].name}
            <b>{money(p.value)}</b>
          </li>
        ))}
      </ul>
    </>
  );
}
