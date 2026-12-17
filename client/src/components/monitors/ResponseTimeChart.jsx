import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDateTime, formatPercent, formatResponseTime } from '../../utils/format.js';

const TEAL = '#0f766e';
const AXIS = { fontSize: 12, fill: '#64748b' };

function ChartTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="font-medium text-slate-900">{formatDateTime(point.time)}</p>
      <p className="mt-1 text-slate-600">Avg response: {formatResponseTime(point.avgResponseMs)}</p>
      <p className="text-slate-600">Uptime: {formatPercent(point.uptime)}</p>
      <p className="text-slate-500">{point.checks} checks</p>
    </div>
  );
}

/**
 * Average response time per time bucket over the whole selected window
 * (`domain` = [start, end] in ms), so a monitor added an hour ago shows its line
 * at the right edge instead of stretched across the chart.
 */
export default function ResponseTimeChart({ series, range, domain }) {
  const data = series.map((point) => ({ ...point, timestamp: new Date(point.time).getTime() }));
  const tickFormat = new Intl.DateTimeFormat(
    undefined,
    range === '24h' ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short' },
  );

  // Five evenly spaced labels across the whole window (start → now).
  const [start, end] = domain;
  const ticks = Array.from({ length: 5 }, (_, i) => start + ((end - start) * i) / 4);

  return (
    <div className="h-64 w-full" role="img" aria-label="Response time chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="responseTimeFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={TEAL} stopOpacity={0.25} />
              <stop offset="100%" stopColor={TEAL} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#e2e8f0" vertical={false} />
          <XAxis
            dataKey="timestamp"
            type="number"
            scale="time"
            domain={domain}
            ticks={ticks}
            allowDataOverflow
            tickFormatter={(value) => tickFormat.format(value)}
            tick={AXIS}
            stroke="#cbd5e1"
            minTickGap={32}
          />
          <YAxis tickFormatter={(value) => `${value} ms`} tick={AXIS} stroke="#cbd5e1" width={70} />
          <Tooltip content={<ChartTooltip />} />
          <Area
            type="monotone"
            dataKey="avgResponseMs"
            stroke={TEAL}
            strokeWidth={2}
            fill="url(#responseTimeFill)"
            dot={data.length < 3}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
