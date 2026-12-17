import mongoose from 'mongoose';
import { applyToJSON } from './plugins/toJSON.js';

/** An outage: opened when a monitor goes down, closed when it recovers. */
const incidentSchema = new mongoose.Schema(
  {
    monitor: { type: mongoose.Schema.Types.ObjectId, ref: 'Monitor', required: true },
    // Copied from the monitor so "all my incidents" is a single indexed query.
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    startedAt: { type: Date, required: true },
    resolvedAt: { type: Date, default: null }, // null = still ongoing
    cause: { type: String, required: true }, // e.g. "HTTP 503" or "Timeout after 10000 ms"
    durationMs: { type: Number, default: null },
  },
  { timestamps: true },
);

incidentSchema.index({ owner: 1, startedAt: -1 });
incidentSchema.index({ monitor: 1, startedAt: -1 });

applyToJSON(incidentSchema);

export const Incident = mongoose.model('Incident', incidentSchema);
