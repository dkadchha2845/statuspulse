/** Rules shared by the Monitor model, request validation and the checker. */

export const HTTP_METHODS = ['GET', 'HEAD'];
export const INTERVAL_OPTIONS = [1, 5, 10, 15, 30, 60]; // minutes
export const TIMEOUT_MIN_MS = 1_000;
export const TIMEOUT_MAX_MS = 30_000;
export const DEFAULT_TIMEOUT_MS = 10_000;
export const DEFAULT_INTERVAL_MINUTES = 5;

export const MONITOR_STATUS = Object.freeze({
  PENDING: 'pending', // not checked yet (new, resumed or URL changed)
  UP: 'up',
  DOWN: 'down',
});

/** A monitor is marked down only after this many failed checks in a row. */
export const FAILURE_THRESHOLD = 2;
