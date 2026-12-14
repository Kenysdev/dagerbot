import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import type { DbProvider } from "../types.js";

export type SqliteProvider = DbProvider & {
  db: Database.Database;
};

// The path is a parameter so a test can hand over a throwaway file and never
// open the bot's own database.
export function createSqliteProvider(
  dbPath = path.resolve(process.cwd(), "data/bot.db")
): SqliteProvider {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new Database(dbPath);
  // Only the journal mode: better-sqlite3 already defaults busy_timeout to 5000 ms.
  db.pragma("journal_mode = WAL");

  return {
    name: "sqlite",

    initialize: async () => {
      console.log("[sqlite] Initialized.");
    },

    // Closing the last connection checkpoints the WAL into the database file and
    // removes it, so bot.db on its own holds everything.
    close: async () => {
      db.close();
    },

    db,
  };
}
