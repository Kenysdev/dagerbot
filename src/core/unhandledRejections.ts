// Node ends the process on a rejected promise that nothing catches. The client
// of discord.js turns a failing listener into an error event, but a collector
// does not, and neither does a promise of our own left without a catch. One
// such slip would take the whole bot down; logged, it costs only what failed.
// Uncaught exceptions are left alone on purpose: after one, the process is in
// a state nobody can vouch for, and restarting is the safe answer.
export function logUnhandledRejections(): void {
  process.on("unhandledRejection", (reason) => {
    console.error("[process] Unhandled promise rejection:", reason);
  });
}
