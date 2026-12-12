import {
  ButtonStyle,
  ComponentType,
  MessageFlags,
  type Guild,
  type MessageCreateOptions,
  type TextBasedChannel,
} from "discord.js";
import type { ChannelGuardRecord, ChannelGuardRepository } from "../../data/types.js";
import {
  CHANNEL_GUARD_RETENTION_MS,
  formatLastChannelClear,
  formatMostRecentCucumberEater,
} from "../../features/channelGuard.js";

// Pinned to the commit that added the image, so no branch rename or cleanup can
// break it. A new image means a new commit and a new URL.
const THUMBNAIL_URL =
  "https://raw.githubusercontent.com/Kenysdev/dagerbot/e70fe0d8daeda77f91cec3d7bd05fea97dabc4c0/assets/channel-guard.png";

const UNKNOWN_MESSAGE = 10008;

type PanelPayload = {
  flags: MessageFlags.IsComponentsV2;
  components: NonNullable<MessageCreateOptions["components"]>;
};

type PanelSync = {
  running: Promise<void>;
  queued: { channel: TextBasedChannel; run: Promise<void> } | null;
};

const panelSyncs = new Map<string, PanelSync>();

// Channels whose panel was retired, because the guard turned off or moved away.
// A sync already in flight, or one asked for by a ban or a sweep that read the
// settings just before the change, would otherwise post the panel back there,
// and nothing would remove it again. Blocking the old channel and not the whole
// guild lets the panel go up in the new channel at once.
const suppressedChannels = new Set<string>();

const panelKey = (guildId: string, channelId: string) => `${guildId}:${channelId}`;

export function activateCucumberPanel(guildId: string, channelId: string): void {
  suppressedChannels.delete(panelKey(guildId, channelId));
}

export function buildCucumberPanelPayload(
  record: ChannelGuardRecord | null
): PanelPayload {
  const cucumberEater =
    record && record.lastCucumberEaterAt > 0
      ? { name: record.lastCucumberEaterName, caughtAt: record.lastCucumberEaterAt }
      : null;

  return {
    flags: MessageFlags.IsComponentsV2,
    components: [
      {
        type: ComponentType.Container,
        components: [
          {
            type: ComponentType.Section,
            components: [
              {
                type: ComponentType.TextDisplay,
                content: [
                  "## Don't post in this channel",
                  "",
                  "This channel is a trap for spam bots: anyone who posts here is banned automatically.",
                  `Members with an exempt role can chat here, and their messages are cleared after ${
                    CHANNEL_GUARD_RETENTION_MS / (60 * 60 * 1000)
                  } hours.`,
                  "",
                  `**Last one caught:** ${formatMostRecentCucumberEater(cucumberEater)}`,
                  `**Last cleanup:** ${formatLastChannelClear(
                    record?.lastChannelClearedAt,
                    record?.lastChannelClearedCount
                  )}`,
                ].join("\n"),
              },
            ],
            accessory: {
              type: ComponentType.Thumbnail,
              media: { url: THUMBNAIL_URL },
            },
          },
          {
            type: ComponentType.ActionRow,
            components: [
              {
                type: ComponentType.Button,
                style: ButtonStyle.Secondary,
                customId: "channel-guard-bans",
                label: `Caught: ${record?.banCount ?? 0}`,
                emoji: { name: "🪤" },
                disabled: true,
              },
            ],
          },
        ],
      },
    ],
  };
}

async function syncPanelNow(
  channel: TextBasedChannel,
  guildId: string,
  repository: ChannelGuardRepository
): Promise<void> {
  const key = panelKey(guildId, channel.id);
  if (suppressedChannels.has(key)) return;
  if (!channel.isSendable()) return;

  const record = await repository.get(guildId);
  const payload = buildCucumberPanelPayload(record);

  if (record?.panelMessageId) {
    try {
      const existing = await channel.messages.fetch(record.panelMessageId);
      if (existing.flags.has(MessageFlags.IsComponentsV2)) {
        await existing.edit(payload);
        return;
      }
      // A classic embed cannot hold a button inside it, so replace it once.
      await existing.delete();
    } catch (error) {
      // Only a deleted panel gets replaced; other errors are real failures.
      if ((error as { code?: number }).code !== UNKNOWN_MESSAGE) throw error;
    }
  }

  // The guard may have been retired while we waited on the database.
  if (suppressedChannels.has(key)) return;

  const message = await channel.send(payload);
  await repository.savePanelMessageId(guildId, message.id);
}

async function runPanelSync(
  sync: PanelSync,
  channel: TextBasedChannel,
  guildId: string,
  repository: ChannelGuardRepository
): Promise<void> {
  try {
    await syncPanelNow(channel, guildId, repository);
  } finally {
    if (!sync.queued) panelSyncs.delete(guildId);
  }
}

// A raid bans many users within seconds. A sync reads the record when it
// starts, so a single queued sync covers every request that arrives while one
// is running, and the panel is edited a few times instead of once per ban.
export function syncCucumberPanel(
  channel: TextBasedChannel,
  guildId: string,
  repository: ChannelGuardRepository
): Promise<void> {
  const sync = panelSyncs.get(guildId);

  if (!sync) {
    const fresh: PanelSync = { running: Promise.resolve(), queued: null };
    panelSyncs.set(guildId, fresh);
    fresh.running = runPanelSync(fresh, channel, guildId, repository);
    return fresh.running;
  }

  if (sync.queued) {
    sync.queued.channel = channel;
    return sync.queued.run;
  }

  const queued: NonNullable<PanelSync["queued"]> = { channel, run: Promise.resolve() };
  queued.run = sync.running
    .catch(() => undefined)
    .then(() => {
      sync.queued = null;
      sync.running = runPanelSync(sync, queued.channel, guildId, repository);
      return sync.running;
    });
  sync.queued = queued;
  return queued.run;
}

// Stats stay in the database, so re-enabling restores the counter.
export async function retireCucumberPanel(
  guild: Guild,
  channelId: string | null,
  repository: ChannelGuardRepository
): Promise<void> {
  // Set before the first await so a sync already in flight cannot re-post.
  if (channelId) suppressedChannels.add(panelKey(guild.id, channelId));

  const panelMessageId = (await repository.get(guild.id))?.panelMessageId;
  if (!panelMessageId) return;

  const channel = channelId
    ? await guild.channels.fetch(channelId).catch(() => null)
    : null;
  if (channel?.isTextBased()) {
    await channel.messages
      .fetch(panelMessageId)
      .then((message) => message.delete())
      .catch(() => undefined);
  }
  await repository.savePanelMessageId(guild.id, "");
}
