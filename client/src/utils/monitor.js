/** Monitor rules shared by the UI. They mirror the server's validation rules. */

export const HTTP_METHODS = ['GET', 'HEAD'];
export const INTERVAL_OPTIONS = [1, 5, 10, 15, 30, 60];
export const TIMEOUT_SECONDS_MIN = 1;
export const TIMEOUT_SECONDS_MAX = 30;

/** What to show: a paused monitor shows "paused" whatever its last status was. */
export function getDisplayStatus(monitor) {
  return monitor.isActive ? monitor.status : 'paused';
}

/** Colour for an uptime %: green ≥ 99, amber ≥ 95, red below, grey when unknown. */
export function uptimeTone(uptime) {
  if (uptime === null || uptime === undefined) return 'muted';
  if (uptime >= 99) return 'good';
  if (uptime >= 95) return 'warn';
  return 'bad';
}

export function formatInterval(minutes) {
  if (minutes === 1) return 'Every minute';
  if (minutes === 60) return 'Every hour';
  return `Every ${minutes} min`;
}

/** Client-side copy of the server rules, so users see mistakes before submitting. */
export function validateMonitorForm(values) {
  const errors = {};

  const name = values.name.trim();
  if (!name) errors.name = 'Name is required';
  else if (name.length > 60) errors.name = 'Name must be at most 60 characters';

  const url = values.url.trim();
  if (!url) {
    errors.url = 'URL is required';
  } else {
    try {
      const parsed = new URL(url);
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('bad protocol');
    } catch {
      errors.url = 'Enter a valid http:// or https:// URL';
    }
  }

  const timeout = Number(values.timeoutSeconds);
  if (
    !Number.isInteger(timeout) ||
    timeout < TIMEOUT_SECONDS_MIN ||
    timeout > TIMEOUT_SECONDS_MAX
  ) {
    errors.timeoutSeconds = `Enter a whole number from ${TIMEOUT_SECONDS_MIN} to ${TIMEOUT_SECONDS_MAX}`;
  }

  if (values.expectedStatus !== '') {
    const status = Number(values.expectedStatus);
    if (!Number.isInteger(status) || status < 100 || status > 599) {
      errors.expectedStatus = 'Enter a status code from 100 to 599, or leave it empty';
    }
  }

  return errors;
}

/** Form values (strings, timeout in seconds) → API body (numbers, timeout in ms). */
export function toMonitorPayload(values) {
  return {
    name: values.name.trim(),
    url: values.url.trim(),
    method: values.method,
    intervalMinutes: Number(values.intervalMinutes),
    timeoutMs: Number(values.timeoutSeconds) * 1000,
    expectedStatus: values.expectedStatus === '' ? null : Number(values.expectedStatus),
  };
}

/** API monitor → form values. */
export function toFormValues(monitor) {
  return {
    name: monitor.name,
    url: monitor.url,
    method: monitor.method,
    intervalMinutes: String(monitor.intervalMinutes),
    timeoutSeconds: String(monitor.timeoutMs / 1000),
    expectedStatus: monitor.expectedStatus === null ? '' : String(monitor.expectedStatus),
  };
}

export const EMPTY_MONITOR_FORM = {
  name: '',
  url: '',
  method: 'GET',
  intervalMinutes: '5',
  timeoutSeconds: '10',
  expectedStatus: '',
};

/** Server field names → form field names (the API uses ms, the form seconds). */
export function mapServerFieldErrors(details = []) {
  const errors = {};
  for (const { field, message } of details) {
    const key = field === 'timeoutMs' ? 'timeoutSeconds' : field;
    errors[key] ??= message;
  }
  return errors;
}
