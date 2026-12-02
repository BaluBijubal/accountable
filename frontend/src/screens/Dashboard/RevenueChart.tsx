/**
 * Revenue won each month over the last 12 months (DB2): Sea Green bars with 6px rounded tops.
 * This month's bar is striped and marked "So far", because the month isn't over. Only the best
 * month carries its value on top.
 */
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Tooltip, XAxis, YAxis } from 'recharts';
import { money, moneyShort } from '../../lib/format';
import { useElementWidth } from '../../lib/useElementWidth';
import { AXIS_TICK, ChartTooltip, MONTH_TICK, moneyTicks, type MonthPoint } from './ChartTooltip';

const GREEN = '#06D6A0';
const HEIGHT = 250;

type LabelProps = { x?: unknown; y?: unknown; width?: unknown; index?: number };

export function RevenueChart({ data }: { data: MonthPoint[] }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const best = data.reduce((b, m, i) => (m.revenue > (data[b]?.revenue ?? 0) ? i : b), -1);
  const current = data.length - 1;
  const ticks = moneyTicks(Math.max(...data.map((m) => m.revenue)));

  const label = ({ x, y, width: w, index }: LabelProps) => {
    if (index !== best && index !== current) return null;
    const cx = Number(x) + Number(w) / 2;
    const top = Number(y) - 8;
    if (index === current) {
      return (
        <text x={cx} y={top} textAnchor="middle" fill="#52717C" style={{ font: '500 11px var(--sans)' }}>
          So far
        </text>
      );
    }
    return (
      <text x={cx} y={top} textAnchor="middle" fill="#073B4C" style={{ font: '500 11px var(--mono)' }}>
        {money(data[index!].revenue)}
      </text>
    );
  };

  return (
    <div
      ref={ref}
      role="img"
      aria-label={`Revenue won each month, last 12 months. ${data.map((m) => `${m.long}: ${money(m.revenue)}`).join('. ')}.`}
    >
      {width > 0 && (
        <BarChart
          width={width}
          height={HEIGHT}
          data={data}
          syncId="months"
          margin={{ top: 26, right: 8, bottom: 0, left: 0 }}
          accessibilityLayer={false}
        >
          <defs>
            <pattern
              id="revenue-so-far"
              width="6"
              height="6"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width="6" height="6" fill="#B4F2E1" />
              <rect width="3" height="6" fill={GREEN} />
            </pattern>
          </defs>
          <CartesianGrid vertical={false} stroke="#E3EAEC" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={MONTH_TICK} dy={4} interval={0} />
          <YAxis
            tickFormatter={(v: number) => moneyShort(v)}
            tickLine={false}
            axisLine={false}
            width={52}
            tickMargin={4}
            tick={AXIS_TICK}
            ticks={ticks}
            domain={[0, ticks[ticks.length - 1]]}
          />
          <Tooltip content={ChartTooltip} cursor={{ fill: 'rgba(7, 59, 76, 0.05)' }} isAnimationActive={false} />
          <Bar dataKey="revenue" radius={[6, 6, 0, 0]} maxBarSize={26} isAnimationActive={false}>
            {data.map((m) => (
              <Cell key={m.month} fill={m.current ? 'url(#revenue-so-far)' : GREEN} />
            ))}
            <LabelList dataKey="revenue" content={label} />
          </Bar>
        </BarChart>
      )}
    </div>
  );
}
