import mongoose from "mongoose";

/**
 * Singleton pattern for Mongoose / MongoDB.
 *
 * Mongoose maintains its own connection internally, but calling
 * `mongoose.connect()` repeatedly (on every hot-reload) triggers deprecation
 * warnings and can queue duplicate open-connection attempts.
 *
 * The cached promise approach ensures connect() is called exactly once per
 * Node.js process lifetime.
 *
 * Required environment variable:
 *   MONGODB_URI – e.g. mongodb+srv://user:pass@cluster.mongodb.net/devcareer
 */

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  throw new Error("Missing environment variable: MONGODB_URI");
}

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

const globalForMongoose = globalThis as unknown as {
  mongoose: MongooseCache | undefined;
};

const cached: MongooseCache = globalForMongoose.mongoose ?? {
  conn: null,
  promise: null,
};

if (!globalForMongoose.mongoose) {
  globalForMongoose.mongoose = cached;
}

export async function connectToMongoDB(): Promise<typeof mongoose> {
  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    cached.promise = mongoose
      .connect(MONGODB_URI!, {
        bufferCommands: false,
      })
      .then((mongooseInstance) => {
        console.log("MongoDB connected");
        return mongooseInstance;
      });
  }

  cached.conn = await cached.promise;
  return cached.conn;
}
