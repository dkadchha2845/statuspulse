/**
 * Shapes documents for API responses: exposes `id` instead of `_id`, drops the
 * internal `__v` version key, and removes any fields listed in `hidden`
 * (e.g. passwordHash) so they can never be sent to the client by accident.
 */
export function applyToJSON(schema, hidden = []) {
  schema.set('toJSON', {
    transform(doc, ret) {
      ret.id = ret._id.toString();
      delete ret._id;
      delete ret.__v;
      for (const field of hidden) delete ret[field];
      return ret;
    },
  });
}
