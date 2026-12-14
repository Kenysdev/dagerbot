// Hosts stop a process with SIGTERM (SIGINT from a terminal, PM2 or Fly.io)
// and kill it after a grace period of their own: Docker 10 s, systemd 90 s,
// PM2 1.6 s, Railway 0 unless RAILWAY_DEPLOYMENT_DRAINING_SECONDS raises it.
// Closing in order ends the gateway session and the database connection
// instead of cutting them. A host that kills sooner leaves things as they were
// before this existed.
const SHUTDOWN_LIMIT_MS = 5_000;
// Discord's close handshake can wait 30 s for an answer; past this, the steps
// behind it still get their turn.
const STEP_LIMIT_MS = 2_000;

export type ShutdownStep = {
  name: string;
  close: () => unknown;
};

function timeout(ms: number): { done: Promise<"timeout">; clear: () => void } {
  let timer: NodeJS.Timeout | undefined;
  const done = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => resolve("timeout"), ms);
  });
  return { done, clear: () => clearTimeout(timer) };
}

async function closeStep(step: ShutdownStep): Promise<void> {
  const limit = timeout(STEP_LIMIT_MS);
  try {
    const closing = Promise.resolve().then(() => step.close());
    if ((await Promise.race([closing, limit.done])) === "timeout") {
      console.warn(`[shutdown] ${step.name} still closing after ${STEP_LIMIT_MS} ms, moving on.`);
    }
  } catch (err) {
    console.error(`[shutdown] Failed to close ${step.name}:`, err);
  } finally {
    limit.clear();
  }
}

export function handleShutdownSignals(): (step: ShutdownStep) => void {
  const steps: ShutdownStep[] = [];
  let shuttingDown = false;

  async function closeAll(): Promise<void> {
    // Last opened, first closed: the Discord client stops writing before the
    // database it writes to goes away.
    for (const step of [...steps].reverse()) await closeStep(step);
    console.log("[shutdown] Done.");
  }

  async function shutdown(signal: NodeJS.Signals): Promise<void> {
    // The same stop often arrives twice: a terminal signals the whole process
    // group and tsx relays it again, and Heroku may repeat its SIGTERM.
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[shutdown] ${signal} received, closing.`);

    const limit = timeout(SHUTDOWN_LIMIT_MS);
    try {
      if ((await Promise.race([closeAll(), limit.done])) === "timeout") {
        console.warn(`[shutdown] Still closing after ${SHUTDOWN_LIMIT_MS} ms, exiting anyway.`);
      }
    } finally {
      process.exit(0);
    }
  }

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);

  return (step) => {
    steps.push(step);
  };
}
