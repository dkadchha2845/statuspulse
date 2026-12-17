import { Link } from 'react-router';
import StatusBadge from '../ui/StatusBadge.jsx';
import { formatPercent, formatRelativeTime, formatResponseTime } from '../../utils/format.js';
import { formatInterval, getDisplayStatus, uptimeTone } from '../../utils/monitor.js';

const UPTIME_COLORS = {
  good: 'text-emerald-700',
  warn: 'text-amber-700',
  bad: 'text-red-700',
  muted: 'text-slate-400',
};

export default function MonitorTable({ monitors }) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-left text-sm">
        <thead className="border-b border-slate-200 text-xs tracking-wide text-slate-500 uppercase">
          <tr>
            <th scope="col" className="px-5 py-3 font-medium">
              Status
            </th>
            <th scope="col" className="px-5 py-3 font-medium">
              Monitor
            </th>
            <th scope="col" className="px-5 py-3 text-right font-medium">
              Uptime 24h
            </th>
            <th scope="col" className="px-5 py-3 text-right font-medium">
              Avg response
            </th>
            <th scope="col" className="px-5 py-3 font-medium">
              Last check
            </th>
            <th scope="col" className="px-5 py-3 font-medium">
              Interval
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {monitors.map((monitor) => (
            <tr key={monitor.id} className="hover:bg-slate-50">
              <td className="px-5 py-3 whitespace-nowrap">
                <StatusBadge status={getDisplayStatus(monitor)} />
              </td>
              <td className="max-w-xs px-5 py-3">
                <Link
                  to={`/monitors/${monitor.id}`}
                  className="font-medium text-slate-900 hover:text-teal-700"
                >
                  {monitor.name}
                </Link>
                <p className="truncate text-xs text-slate-500" title={monitor.url}>
                  {monitor.method} {monitor.url}
                </p>
              </td>
              <td
                className={`px-5 py-3 text-right font-medium tabular-nums ${UPTIME_COLORS[uptimeTone(monitor.uptime24h)]}`}
              >
                {formatPercent(monitor.uptime24h)}
              </td>
              <td className="px-5 py-3 text-right text-slate-700 tabular-nums">
                {formatResponseTime(monitor.avgResponseMs24h)}
              </td>
              <td className="px-5 py-3 whitespace-nowrap text-slate-600">
                {formatRelativeTime(monitor.lastCheckedAt)}
                {monitor.lastError && monitor.isActive && (
                  <p className="max-w-48 truncate text-xs text-red-600" title={monitor.lastError}>
                    {monitor.lastError}
                  </p>
                )}
              </td>
              <td className="px-5 py-3 whitespace-nowrap text-slate-600">
                {formatInterval(monitor.intervalMinutes)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
