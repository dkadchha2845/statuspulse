import mongoose from 'mongoose';
import { applyToJSON } from './plugins/toJSON.js';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    // `unique` creates a unique index, so MongoDB itself rejects duplicate emails.
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // `select: false` = not loaded by normal queries; login must ask for it explicitly.
    passwordHash: { type: String, required: true, select: false },
  },
  { timestamps: true },
);

applyToJSON(userSchema, ['passwordHash']);

export const User = mongoose.model('User', userSchema);
