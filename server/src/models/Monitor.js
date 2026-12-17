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

applyToJSON(monitorSchema);

export const Monitor = mongoose.model('Monitor', monitorSchema);
