import type { SqliteProvider } from "../providers/sqlite.js";
import type { ChannelGuardRecord, ChannelGuardRepository } from "../types.js";

// Same name as the Mongo collection, so both providers describe one dataset.
const TABLE = "channel_guard_stats";

type RawRow = {
  guild_id: string;
  panel_message_id: string;
  last_cucumber_eater_name: string;
  last_cucumber_eater_at: number;
  ban_count: number;
  last_channel_cleared_at: number;
  last_channel_cleared_count: number;
};

function rowToRecord(row: RawRow): ChannelGuardRecord {
  return {
    guildId: row.guild_id,
    panelMessageId: row.panel_message_id,
    lastCucumberEaterName: row.last_cucumber_eater_name,
    lastCucumberEaterAt: row.last_cucumber_eater_at,
    banCount: row.ban_count,
    lastChannelClearedAt: row.last_channel_cleared_at,
    lastChannelClearedCount: row.last_channel_cleared_count,
  };
}

// STRICT gives the engine the same type guarantees the Mongo side gets from its
// $jsonSchema validator, and the defaults let any write create the row on its
// own, as the Mongo upserts do with $setOnInsert. WITHOUT ROWID suits one short
// row per guild keyed by text.
const CREATE_TABLE = `
  CREATE TABLE IF NOT EXISTS ${TABLE} (
    guild_id                   TEXT    NOT NULL PRIMARY KEY,
    panel_message_id           TEXT    NOT NULL DEFAULT '',
    last_cucumber_eater_name   TEXT    NOT NULL DEFAULT '',
    last_cucumber_eater_at     INTEGER NOT NULL DEFAULT 0 CHECK (last_cucumber_eater_at >= 0),
    ban_count                  INTEGER NOT NULL DEFAULT 0 CHECK (ban_count >= 0),
    last_channel_cleared_at    INTEGER NOT NULL DEFAULT 0 CHECK (last_channel_cleared_at >= 0),
    last_channel_cleared_count INTEGER NOT NULL DEFAULT 0 CHECK (last_channel_cleared_count >= 0)
  ) STRICT, WITHOUT ROWID
`;

export function createChannelGuardRepository(
  provider: SqliteProvider
): ChannelGuardRepository {
  const { db } = provider;

  db.exec(CREATE_TABLE);

  const getStmt = db.prepare<[string], RawRow>(
    `SELECT * FROM ${TABLE} WHERE guild_id = ?`
  );

  // One statement, so two bans landing together cannot lose a count.
  const recordCatchStmt = db.prepare<[string, string, number]>(`
    INSERT INTO ${TABLE} (guild_id, last_cucumber_eater_name, last_cucumber_eater_at, ban_count)
    VALUES (?, ?, ?, 1)
    ON CONFLICT (guild_id) DO UPDATE SET
      ban_count                = ban_count + 1,
      last_cucumber_eater_name = excluded.last_cucumber_eater_name,
      last_cucumber_eater_at   = excluded.last_cucumber_eater_at
  `);

  const savePanelStmt = db.prepare<[string, string]>(`
    INSERT INTO ${TABLE} (guild_id, panel_message_id)
    VALUES (?, ?)
    ON CONFLICT (guild_id) DO UPDATE SET
      panel_message_id = excluded.panel_message_id
  `);

  const markClearedStmt = db.prepare<[string, number, number]>(`
    INSERT INTO ${TABLE} (guild_id, last_channel_cleared_at, last_channel_cleared_count)
    VALUES (?, ?, ?)
    ON CONFLICT (guild_id) DO UPDATE SET
      last_channel_cleared_at    = excluded.last_channel_cleared_at,
      last_channel_cleared_count = excluded.last_channel_cleared_count
  `);

  return {
    get: async (guildId) => {
      const row = getStmt.get(guildId);
      return row ? rowToRecord(row) : null;
    },

    recordCatch: async (guildId, userName, at) => {
      recordCatchStmt.run(guildId, userName, at);
    },

    savePanelMessageId: async (guildId, messageId) => {
      savePanelStmt.run(guildId, messageId);
    },

    markChannelCleared: async (guildId, at, count) => {
      markClearedStmt.run(guildId, at, count);
    },
  };
}
