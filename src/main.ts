import { loadConfig } from "./config/env";
import { createFixedWindowLimiter } from "./core/rateLimit";
import { createOpenAIClient } from "./infra/openaiClient";
import { createChatService, type ChatService } from "./features/chat";
import { startHealthServer } from "./infra/healthServer";
import { startDiscordBot } from "./bot/discordBot";
import { createDataLayer } from "./data/index.js";
import { createSettingsManager } from "./config/settingsManager.js";
import { logUnhandledRejections } from "./core/unhandledRejections.js";
import { handleShutdownSignals } from "./core/gracefulShutdown.js";

async function main() {
  const config = loadConfig();

  const dataLayer = await createDataLayer();
  onShutdown({ name: "database", close: dataLayer.close });
  const settingsManager = await createSettingsManager(dataLayer.settingsRepository);

  const apiKey = process.env.OPENAI_API_KEY;
  let chatService: ChatService | null = null;
  if (apiKey) {
    chatService = createChatService({
      config,
      openai: createOpenAIClient(apiKey),
      sessionRepository: dataLayer.sessionRepository,
      allowUser: createFixedWindowLimiter(config.rateLimitUserPerMin),
      allowSession: createFixedWindowLimiter(config.rateLimitSessionPerMin),
    });
  } else {
    console.warn("OPENAI_API_KEY not set. Chat disabled; every other feature works.");
  }

  if (config.port !== null) {
    const server = startHealthServer(config.port);
    onShutdown({
      name: "health server",
      close: () => new Promise<void>((resolve) => server.close(() => resolve())),
    });
  }

  const client = await startDiscordBot({ chatService, settingsManager, dataLayer });
  if (client) onShutdown({ name: "Discord client", close: () => client.destroy() });
}

logUnhandledRejections();
const onShutdown = handleShutdownSignals();

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
