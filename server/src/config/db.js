import mongoose from 'mongoose';

/** Connect to MongoDB. Throws if the server cannot be reached in time. */
export async function connectDB(uri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
  console.log(`MongoDB connected (${mongoose.connection.name})`);
}

export async function disconnectDB() {
  await mongoose.disconnect();
}

/** True when Mongoose has an open connection (readyState 1 = connected). */
export function isDBConnected() {
  return mongoose.connection.readyState === 1;
}
