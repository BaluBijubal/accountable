/**
 * Deals won each month (DB3): a 2px Cerulean line with a dot on each month, ringed in white. It's
 * drawn as two series: solid up to last month, and dashed from last month to this month, whose
 * dot is hollow because the month isn't over. On this narrow chart, months are single letters.
 */
import { Area, CartesianGrid, ComposedChart, Line, Tooltip, XAxis, YAxis } from 'recharts';
import { useElementWidth } from '../../lib/useElementWidth';
import { AXIS_TICK, ChartTooltip, MONTH_TICK, countTicks, type MonthPoint } from './ChartTooltip';

const CERULEAN = '#118AB2';
const HEIGHT = 250;

type DotProps = { cx?: number; cy?: number; index?: number; value?: unknown };

export function DealsWonChart({ data }: { data: MonthPoint[] }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const current = data.length - 1;
  const ticks = countTicks(Math.max(...data.map((m) => m.deals)));

  const solidDot = ({ cx, cy, index, value }: DotProps) =>
    value === null || value === undefined || cx === undefined || cy === undefined ? (
      <g key={`s${index}`} />
    ) : (
      <circle key={`s${index}`} cx={cx} cy={cy} r={4} fill={CERULEAN} stroke="#fff" strokeWidth={2} />
    );
  const hollowDot = ({ cx, cy, index }: DotProps) =>
    index !== current || cx === undefined || cy === undefined ? (
      <g key={`d${index}`} />
    ) : (
      <circle key={`d${index}`} cx={cx} cy={cy} r={4} fill="#fff" stroke={CERULEAN} strokeWidth={2} />
    );

  return (
    <div ref={ref} role="img" aria-label={`Deals won each month, last 12 months. ${data.map((m) => `${m.long}: ${m.deals}`).join('. ')}.`}>
      {width > 0 && (
        <ComposedChart width={width} height={HEIGHT} data={data} syncId="months" margin={{ top: 26, right: 14, bottom: 0, left: 0 }} accessibilityLayer={false}>
          <CartesianGrid vertical={false} stroke="#E3EAEC" />
          <XAxis dataKey="letter" tickLine={false} axisLine={false} tick={MONTH_TICK} dy={6} interval={0} />
          <YAxis domain={[0, ticks[ticks.length - 1]]} ticks={ticks} tickLine={false} axisLine={false} width={30} tick={AXIS_TICK} />
          <Tooltip content={ChartTooltip} cursor={{ stroke: '#C9D5D9' }} isAnimationActive={false} />
          <Area dataKey="solid" type="linear" stroke="none" fill={CERULEAN} fillOpacity={0.08} isAnimationActive={false} connectNulls={false} activeDot={false} />
          <Line dataKey="dashed" type="linear" stroke={CERULEAN} strokeWidth={2} strokeDasharray="4 4" dot={hollowDot} activeDot={false} isAnimationActive={false} />
          <Line dataKey="solid" type="linear" stroke={CERULEAN} strokeWidth={2} dot={solidDot} activeDot={{ r: 5, fill: CERULEAN, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
        </ComposedChart>
      )}
    </div>
  );
}
