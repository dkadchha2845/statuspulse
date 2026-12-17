/** Display helpers. All return "—" for missing values so the UI never shows "null". */

export const EMPTY = '—';

export function formatResponseTime(ms) {
  if (ms === null || ms === undefined) return EMPTY;
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(2)} s`;
}

export function formatPercent(value) {
  if (value === null || value === undefined) return EMPTY;
  // Number(...) drops trailing zeros: 99.5 → "99.5%", 100 → "100%".
  return `${Number(value.toFixed(2))}%`;
}

/** 45000 → "45s", 754000 → "12m 34s", 11_100_000 → "3h 5m", 2 days → "2d 0h". */
export function formatDuration(ms) {
  if (ms === null || ms === undefined) return EMPTY;
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

/** How long something has been going on, e.g. an ongoing incident. */
export function formatElapsedSince(date, now = Date.now()) {
  return formatDuration(now - new Date(date).getTime());
}

const relativeFormat = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

/** "just now", "3 minutes ago", "in 2 minutes", "yesterday"… */
export function formatRelativeTime(date, now = Date.now()) {
  if (!date) return 'Never';
  const diffSeconds = Math.round((new Date(date).getTime() - now) / 1000);
  const abs = Math.abs(diffSeconds);

  if (abs < 45) return diffSeconds <= 0 ? 'just now' : 'in a few seconds';
  if (abs < 3600) return relativeFormat.format(Math.round(diffSeconds / 60), 'minute');
  if (abs < 86_400) return relativeFormat.format(Math.round(diffSeconds / 3600), 'hour');
  return relativeFormat.format(Math.round(diffSeconds / 86_400), 'day');
}

const dateTimeFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export function formatDateTime(date) {
  return date ? dateTimeFormat.format(new Date(date)) : EMPTY;
}
