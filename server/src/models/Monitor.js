import mongoose from 'mongoose';
import { applyToJSON } from './plugins/toJSON.js';
import {
  DEFAULT_INTERVAL_MINUTES,
  DEFAULT_TIMEOUT_MS,
  HTTP_METHODS,
  INTERVAL_OPTIONS,
  MONITOR_STATUS,
  TIMEOUT_MAX_MS,
  TIMEOUT_MIN_MS,
} from '../constants/monitor.js';

const monitorSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },

    // What to check (set by the user)
    name: { type: String, required: true, trim: true, maxlength: 60 },
    url: { type: String, required: true, trim: true, maxlength: 2048 },
    method: { type: String, enum: HTTP_METHODS, default: 'GET' },
    intervalMinutes: { type: Number, enum: INTERVAL_OPTIONS, default: DEFAULT_INTERVAL_MINUTES },
    timeoutMs: {
      type: Number,
      min: TIMEOUT_MIN_MS,
      max: TIMEOUT_MAX_MS,
      default: DEFAULT_TIMEOUT_MS,
    },
    // null = any 2xx/3xx response counts as up
    expectedStatus: { type: Number, min: 100, max: 599, default: null },
    isActive: { type: Boolean, default: true }, // false = paused

    // This monitor's place in the owner's limit: 0 to MAX_MONITORS_PER_USER - 1.
    // See the unique index below. Monitors created before this field existed have none.
    slot: { type: Number, min: 0 },

    // Current state (set by the checker)
    status: {
      type: String,
      enum: Object.values(MONITOR_STATUS),
      default: MONITOR_STATUS.PENDING,
    },
    consecutiveFailures: { type: Number, default: 0 },
    nextCheckAt: { type: Date, default: () => new Date() },
    lastCheckedAt: { type: Date, default: null },
    lastResponseTimeMs: { type: Number, default: null },
    lastStatusCode: { type: Number, default: null },
    lastError: { type: String, default: null },
  },
  { timestamps: true },
);

// List a user's monitors, newest first.
monitorSchema.index({ owner: 1, createdAt: -1 });
// Scheduler query: active monitors whose next check is due.
monitorSchema.index({ isActive: 1, nextCheckAt: 1 });
// Enforces the per-user monitor limit: MongoDB refuses a second monitor in the
// same slot, so simultaneous creates cannot go over it. Monitors without a slot
// (older data) are left out of the index.
monitorSchema.index(
  { owner: 1, slot: 1 },
  { unique: true, partialFilterExpression: { slot: { $exists: true } } },
);

applyToJSON(monitorSchema, ['slot']);

export const Monitor = mongoose.model('Monitor', monitorSchema);
