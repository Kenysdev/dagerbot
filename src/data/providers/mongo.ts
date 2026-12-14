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
  logOutages(connection);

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

// Two lines per outage, however long it lasts: one when the server is lost and
// one when it is back. Every operation that fails is still logged where it
// fails, but only this pair tells how often the database goes away and for how
// long.
function logOutages(connection: Connection): void {
  let lostAt: number | null = null;
  let closing = false;

  // Only a close of our own goes through "disconnecting"; a lost server goes
  // straight to "disconnected".
  connection.on("disconnecting", () => {
    closing = true;
  });

  connection.on("disconnected", () => {
    if (closing || lostAt !== null) return;
    lostAt = Date.now();
    console.error("[mongo] Connection lost. Retrying in the background.");
  });

  connection.on("reconnected", () => {
    if (lostAt === null) return;
    const seconds = Math.round((Date.now() - lostAt) / 1000);
    lostAt = null;
    console.log(`[mongo] Reconnected after ${seconds} s.`);
  });
}
