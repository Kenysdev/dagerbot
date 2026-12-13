<!--
Template. Whoever runs an instance of this bot is responsible for its data, so this policy
must describe that deployment. Replace every [bracketed] field, delete this comment, and
check that the text still matches what your instance does. On the MongoDB branch the AI chat
history is stored in the database until it expires, so say so; if you leave the AI chat off,
drop what refers to it.
-->

# Privacy Policy

_Last updated: [YYYY-MM-DD]_

This policy explains what **[Bot name]** handles when you use it on Discord. [Bot name] is run
by **[operator name]**, who hosts it and is responsible for the data described here.

## What the bot stores

The bot keeps this in its database, on the server where [operator name] runs it:

- **Server settings.** For each server, what its administrators configure: channel and role
  IDs, reaction emojis, how much of a banned member's history is deleted, the wait between
  memes, and the meme reward role, goal and announcement.
- **Meme counts.** For each server and member: the Discord user ID, how many memes the member
  has posted, and when counting started and last changed. They feed the meme ranking and the
  reward role.
- **Channel guard panel.** For each server: the ID of the panel message, how many members the
  trap has banned, the display name of the last one and when it happened, and the time and
  size of the last cleanup.

## What the bot handles without storing it

- **Messages in channels where a feature is on.** The bot reads them to react to memes, remove
  what is not allowed, apply the wait between memes, or act in the trap channel. It does not
  keep them.
- **Conversations with the AI chat**, when [operator name] has it enabled. Your message, your
  Discord display name and, if you reply to another message, that message and its author's
  name are sent to OpenAI to write the reply, together with a short recent history of the
  conversation, at most [10] messages counting the bot's. That history is kept in memory,
  forgotten after [1 hour] without activity or when the bot restarts, and never written to the
  database.
- **Short-lived counters in memory**, such as usage limits and the wait between memes. They are
  lost when the bot restarts.
- **Error logs.** When something fails, the bot writes the server and user IDs involved to its
  log, which [hosting provider] keeps for as long as it keeps logs.

## Messages the bot removes

Depending on how each server configures it:

- **Trap channel.** Posting there gets a member banned, unless they have an exempt role or a
  moderation permission. Discord then deletes that member's recent messages across the server,
  as far back as the server has set. Messages in that channel older than 24 hours, except
  pinned ones, are deleted automatically.
- **Meme channel.** The bot may delete messages that are not images or videos, memes posted
  during the wait, and messages with several memes at once.

## Third parties

- **Discord**, which delivers messages and events to the bot and carries out its actions.
- **OpenAI**, only for the AI chat: it receives the conversation described above to write the
  reply, under its own API data policy.
- **[Hosting provider]**, where [operator name] runs the bot and keeps its database.

Your data is not sold, rented or shared with advertisers or data brokers.

## How long data is kept, and how to delete it

Settings, meme counts and panel data stay while the bot serves the server, until
[operator name] deletes them. To have the data about you or your server removed, contact
[contact method].

## Contact

Questions about this policy go to [contact method].

_Based on the policy Felipe Calderón wrote for Dagerbot._
