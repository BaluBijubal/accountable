/**
 * Deals won each month (DB3): a 2px Cerulean line with a dot on each month, ringed in the panel color. It's
 * drawn as two series: solid up to last month, and dashed from last month to this month, whose
 * dot is hollow because the month isn't over. The best finished month (the latest, if several tie)
 * carries its count above its dot. Each month sits in the middle of an even slot, as the bars do
 * beside it. On this narrow chart, months are single letters.
 */
import { Area, CartesianGrid, ComposedChart, Line, Tooltip, XAxis, YAxis } from 'recharts';
import { useElementWidth } from '../../lib/useElementWidth';
import { AXIS_TICK, ChartTooltip, MONTH_TICK, countTicks, type MonthPoint } from './ChartTooltip';

const CERULEAN = 'var(--info)';
const HEIGHT = 250;
const Y_AXIS = 30;
const RIGHT = 14;

type DotProps = { cx?: number; cy?: number; index?: number; value?: unknown };

export function DealsWonChart({ data }: { data: MonthPoint[] }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const current = data.length - 1;
  const ticks = countTicks(Math.max(...data.map((m) => m.deals)));
  const best = data.reduce((b, m, i) => (i < current && m.deals > 0 && m.deals >= (data[b]?.deals ?? 0) ? i : b), -1);
  // Half a month's slot at each end, so the first and last dots sit in the middle of theirs.
  const halfSlot = Math.max(0, (width - Y_AXIS - RIGHT) / 24);

  const solidDot = ({ cx, cy, index, value }: DotProps) =>
    value === null || value === undefined || cx === undefined || cy === undefined ? (
      <g key={`s${index}`} />
    ) : (
      <g key={`s${index}`}>
        <circle cx={cx} cy={cy} r={4} fill={CERULEAN} stroke="var(--panel)" strokeWidth={2} />
        {index === best && (
          <text x={cx} y={cy - 12} textAnchor="middle" fill="var(--ink)" style={{ font: '500 11px var(--mono)' }}>
            {data[best].deals}
          </text>
        )}
      </g>
    );
  const hollowDot = ({ cx, cy, index }: DotProps) =>
    index !== current || cx === undefined || cy === undefined ? (
      <g key={`d${index}`} />
    ) : (
      <circle key={`d${index}`} cx={cx} cy={cy} r={4} fill="var(--panel)" stroke={CERULEAN} strokeWidth={2} />
    );

  return (
    <div
      ref={ref}
      role="img"
      aria-label={`Deals won each month, last 12 months. ${data.map((m) => `${m.long}: ${m.deals}`).join('. ')}.`}
    >
      {width > 0 && (
        <ComposedChart
          width={width}
          height={HEIGHT}
          data={data}
          syncId="months"
          margin={{ top: 26, right: RIGHT, bottom: 0, left: 0 }}
          accessibilityLayer={false}
        >
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis
            dataKey="letter"
            tickLine={false}
            axisLine={false}
            tick={MONTH_TICK}
            dy={4}
            interval={0}
            padding={{ left: halfSlot, right: halfSlot }}
          />
          <YAxis
            domain={[0, ticks[ticks.length - 1]]}
            ticks={ticks}
            tickLine={false}
            axisLine={false}
            width={Y_AXIS}
            tickMargin={4}
            tick={AXIS_TICK}
          />
          <Tooltip content={ChartTooltip} cursor={{ stroke: 'var(--field-line)' }} isAnimationActive={false} />
          <Area
            dataKey="solid"
            type="linear"
            stroke="none"
            fill={CERULEAN}
            fillOpacity={0.08}
            isAnimationActive={false}
            connectNulls={false}
            activeDot={false}
          />
          <Line
            dataKey="dashed"
            type="linear"
            stroke={CERULEAN}
            strokeWidth={2}
            strokeDasharray="4 4"
            dot={hollowDot}
            activeDot={false}
            isAnimationActive={false}
          />
          <Line
            dataKey="solid"
            type="linear"
            stroke={CERULEAN}
            strokeWidth={2}
            dot={solidDot}
            activeDot={{ r: 5, fill: CERULEAN, stroke: 'var(--panel)', strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </ComposedChart>
      )}
    </div>
  );
}
