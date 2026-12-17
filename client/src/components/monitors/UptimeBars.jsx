import { formatDateTime, formatPercent } from '../../utils/format.js';
import { uptimeTone } from '../../utils/monitor.js';

const BAR_COLORS = {
  good: 'bg-emerald-500',
  warn: 'bg-amber-400',
  bad: 'bg-red-500',
  empty: 'bg-slate-200',
};

function describeSlot({ time, point }) {
  if (!point) return `${formatDateTime(time)} · No checks`;
  return `${formatDateTime(time)} · ${formatPercent(point.uptime)} up · ${point.checks} checks`;
}

/**
 * One thin bar per time slot across the whole range, coloured by uptime: a
 * quick visual of when outages happened. Grey slots had no checks.
 */
export default function UptimeBars({ slots }) {
  return (
    <div>
      <div className="flex h-8 items-stretch gap-px" role="img" aria-label="Uptime over time">
        {slots.map((slot) => (
          <div
            key={slot.time}
            className={`min-w-px flex-1 rounded-[1px] ${
              slot.point ? BAR_COLORS[uptimeTone(slot.point.uptime)] : BAR_COLORS.empty
            }`}
            title={describeSlot(slot)}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-slate-500">
        <span>{formatDateTime(slots[0].time)}</span>
        <span>Now</span>
      </div>
    </div>
  );
}
