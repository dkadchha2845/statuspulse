import mongoose from 'mongoose';
import { applyToJSON } from './plugins/toJSON.js';
import { env } from '../config/env.js';

/**
 * One row per HTTP check. Kept in its own collection (not an array inside the
 * monitor) because a 1-minute monitor creates 1,440 checks a day.
 */
const checkSchema = new mongoose.Schema(
  {
    monitor: { type: mongoose.Schema.Types.ObjectId, ref: 'Monitor', required: true },
    ok: { type: Boolean, required: true },
    statusCode: { type: Number, default: null }, // null when no response (timeout, DNS…)
    responseTimeMs: { type: Number, required: true },
    error: { type: String, default: null },
    checkedAt: { type: Date, required: true, default: () => new Date() },
  },
  { versionKey: false },
);

// Recent checks for one monitor, and stats over a time window.
checkSchema.index({ monitor: 1, checkedAt: -1 });
// TTL index: MongoDB deletes checks automatically once they are older than the
// retention period, so the collection cannot grow forever.
checkSchema.index(
  { checkedAt: 1 },
  { expireAfterSeconds: env.CHECK_RETENTION_DAYS * 24 * 60 * 60 },
);

applyToJSON(checkSchema);

export const Check = mongoose.model('Check', checkSchema);
