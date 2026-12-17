import { Link } from 'react-router';
import {
  formatDateTime,
  formatDuration,
  formatElapsedSince,
  formatRelativeTime,
} from '../../utils/format.js';

/** A list of incidents; `showMonitor` adds the monitor name (for the all-incidents page). */
export default function IncidentList({ incidents, showMonitor = false }) {
  return (
    <ul className="divide-y divide-slate-100">
      {incidents.map((incident) => {
        const ongoing = !incident.resolvedAt;
        return (
          <li key={incident.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 px-5 py-3">
            <span
              className={`mt-0.5 inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${
                ongoing
                  ? 'bg-red-50 text-red-700 ring-red-600/20'
                  : 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
              }`}
            >
              {ongoing ? 'Ongoing' : 'Resolved'}
            </span>
            <div className="min-w-0 flex-1">
              {showMonitor && (
                <Link
                  to={`/monitors/${incident.monitor.id}`}
                  className="font-medium text-slate-900 hover:text-teal-700"
                >
                  {incident.monitor.name}
                </Link>
              )}
              <p
                className={
                  showMonitor ? 'text-sm text-slate-600' : 'text-sm font-medium text-slate-900'
                }
              >
                {incident.cause}
              </p>
              <p className="text-xs text-slate-500">
                Started {formatDateTime(incident.startedAt)} (
                {formatRelativeTime(incident.startedAt)})
                {!ongoing && ` · Resolved ${formatDateTime(incident.resolvedAt)}`}
              </p>
            </div>
            <p className="text-sm whitespace-nowrap text-slate-600 tabular-nums">
              {ongoing
                ? `Down for ${formatElapsedSince(incident.startedAt)}`
                : `Lasted ${formatDuration(incident.durationMs)}`}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
