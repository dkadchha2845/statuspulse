import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

export async function registerUser({ name, email, password }) {
  if (await User.exists({ email })) {
    throw ApiError.conflict('An account with this email already exists', 'EMAIL_TAKEN');
  }

  const passwordHash = await bcrypt.hash(password, env.BCRYPT_ROUNDS);
  try {
    return await User.create({ name, email, passwordHash });
  } catch (err) {
    // Two sign-ups with the same email at the same moment can both pass the
    // check above; the unique index stops the second one here.
    if (err.code === 11000) {
      throw ApiError.conflict('An account with this email already exists', 'EMAIL_TAKEN');
    }
    throw err;
  }
}

export async function loginUser({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const passwordMatches = user ? await bcrypt.compare(password, user.passwordHash) : false;

  // Same message for "no such email" and "wrong password", so the API does not
  // reveal which emails have accounts.
  if (!passwordMatches) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }
  return user;
}
