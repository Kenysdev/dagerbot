// Data layer provider selection — the app entry point never names a concrete
// provider; it only calls createDataLayer(). The imports below are the single
// place where that choice is made, so swapping providers touches this file and
// nothing else.
//
// See docs/extensibility-en.md for the provider strategy.

import type {
  SettingsRepository,
  MemeRepository,
  SessionRepository,
  ChannelGuardRepository,
} from "./types.js";
import { createSqliteProvider } from "./providers/sqlite.js";
import { createSettingsRepository } from "./repositories/sqliteSettingsRepository.js";
import { createMemeRepository } from "./repositories/sqliteMemeRepository.js";
import { createMemorySessionRepository } from "./repositories/memorySessionRepository.js";
import { createChannelGuardRepository } from "./repositories/sqliteChannelGuardRepository.js";

export type DataLayer = {
  settingsRepository: SettingsRepository;
  memeRepository: MemeRepository;
  sessionRepository: SessionRepository;
  channelGuardRepository: ChannelGuardRepository;
  // newRepository: NewRepository; <- next feature
  close: () => Promise<void>;
};

export async function createDataLayer(): Promise<DataLayer> {
  const provider = createSqliteProvider();
  await provider.initialize();
  console.log("[db] Using provider: sqlite");

  return {
    settingsRepository: createSettingsRepository(provider),
    memeRepository: createMemeRepository(provider),
    sessionRepository: createMemorySessionRepository(),
    channelGuardRepository: createChannelGuardRepository(provider),
    // newRepository: createNewRepository(provider), <- next feature
    close: () => provider.close(),
  };
}
