/**
 * The sales funnel (DB4): a centred funnel of five bands, New to Won, for the deals created in the
 * last 12 months. Each band narrows from its stage's value to the next one's, and Won is a
 * straight-sided block. The value sits inside each band; the stage's dot, name and deal count sit
 * on the left, and the share of the stage before on the right, in rows the same height as the bands.
 */
import { Cell, Funnel as RechartsFunnel, FunnelChart, LabelList, Tooltip } from 'recharts';
import type { FunnelStage } from '../../api/types';
import { money, percent, plural } from '../../lib/format';
import { STAGE } from '../../lib/stages';
import { useElementWidth } from '../../lib/useElementWidth';
import s from './Dashboard.module.css';

const ROW = 57;

type Band = FunnelStage & { name: string; fill: string; ink: string };
type LabelProps = { x?: unknown; y?: unknown; width?: unknown; height?: unknown; index?: number };

function FunnelTip({ active, payload }: { active?: boolean; payload?: readonly { payload?: unknown }[] }) {
  const band = payload?.[0]?.payload as Band | undefined;
  if (!active || !band) return null;
  return (
    <div className={s.tooltip}>
      <b>{band.name}</b>
      <span>
        {money(band.value)} in {plural(band.count, 'deal', 'deals')} reached this stage
      </span>
    </div>
  );
}

/** What a screen reader hears: each stage's value and deal count, and its share of the stage before. */
function describeFunnel(bands: Band[]) {
  const stages = bands.map((b, i) => {
    const share = b.share !== null ? `, ${b.share}% of ${bands[i - 1].name}` : '';
    return `${b.name}: ${money(b.value)} in ${plural(b.count, 'deal', 'deals')}${share}`;
  });
  return `Sales funnel: value of deals created in the last 12 months that reached each stage. ${stages.join('. ')}.`;
}

export function Funnel({ stages }: { stages: FunnelStage[] }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const bands: Band[] = stages.map((f) => ({
    ...f,
    name: STAGE[f.stage].name,
    fill: STAGE[f.stage].band,
    ink: STAGE[f.stage].bandInk,
  }));
  const empty = bands.every((b) => b.value === 0);

  const valueLabel = ({ x, y, width: w, height: h, index }: LabelProps) => {
    const band = bands[index!];
    return (
      <text
        x={Number(x) + Number(w) / 2}
        y={Number(y) + Number(h) / 2}
        textAnchor="middle"
        dominantBaseline="central"
        fill={band.value > 0 ? band.ink : 'var(--ink-muted)'}
        style={{ font: '500 15px var(--mono)', letterSpacing: '-0.03em' }}
      >
        {money(band.value)}
      </text>
    );
  };

  return (
    <div className={s.funnel} role="img" aria-label={describeFunnel(bands)}>
      <ol className={s.funnelNames} aria-hidden="true">
        {bands.map((b) => (
          <li key={b.stage} style={{ height: ROW }}>
            <span className={s.funnelName}>
              <i style={{ background: STAGE[b.stage].color }} />
              {b.name}
            </span>
            <span className={s.funnelCount}>{plural(b.count, 'deal', 'deals')}</span>
          </li>
        ))}
      </ol>
      <div ref={ref} className={s.funnelBands}>
        {width > 0 && !empty && (
          <FunnelChart
            width={width}
            height={ROW * bands.length}
            margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
            accessibilityLayer={false}
          >
            <Tooltip content={FunnelTip} cursor={false} isAnimationActive={false} />
            <RechartsFunnel
              dataKey="value"
              nameKey="name"
              data={bands}
              lastShapeType="rectangle"
              stroke="var(--panel)"
              strokeWidth={3}
              isAnimationActive={false}
            >
              {bands.map((b) => (
                <Cell key={b.stage} fill={b.fill} />
              ))}
              <LabelList dataKey="value" content={valueLabel} />
            </RechartsFunnel>
          </FunnelChart>
        )}
        {empty && <p className={s.funnelEmpty}>No deals created in the last 12 months</p>}
      </div>
      <ol className={s.funnelShares} aria-hidden="true">
        {bands.map((b, i) => (
          <li key={b.stage} style={{ height: ROW }}>
            {b.share !== null && (
              <>
                <span className={s.funnelShare}>{percent(b.share)}</span>
                <span className={s.funnelCount}>of {bands[i - 1].name}</span>
              </>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
