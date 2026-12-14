import mongoose, { type Connection } from "mongoose";
import type { DbProvider } from "../types.js";

// Bounded on purpose. The driver defaults to 100 sockets per connection, and a
// deploy that briefly overlaps with the previous instance doubles that — enough
// to matter on a small cluster.
const MAX_POOL_SIZE = 10;

export type MongoProvider = DbProvider & {
  connection: Connection;
};

function readMongoUri(): string {
  return process.env.MONGODB_URI ?? process.env.MONGO_URL ?? process.env.DATABASE_URL ?? "";
}

// Read when called, not when imported, and replaceable: a test passes its own
// server, so a missing setting can never send it to the database in .env.
export function createMongoProvider(uri = readMongoUri()): MongoProvider {
  if (!uri) {
    throw new Error("MONGODB_URI is required.");
  }

  // A connection of its own rather than the global mongoose singleton, so the
  // repositories receive it explicitly and the dependency shows up in their
  // signature instead of being picked out of module state.
  const connection = mongoose.createConnection(uri, { maxPoolSize: MAX_POOL_SIZE });

  return {
    name: "mongo",
    connection,

    initialize: async () => {
      await connection.asPromise();
      console.log("[mongo] Connected.");
    },

    close: async () => {
      await connection.close();
    },
  };
}
