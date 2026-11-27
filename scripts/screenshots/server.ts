/**
 * A Vite dev server of this checkout's own, on a free port, for a tool to run
 * against and stop again afterwards. Never one found running: `pnpm dev` uses its
 * configured port and may be serving something else.
 *
 * Vite is started in-process through its API, as `scripts/tunnel/index.ts` does, so
 * `vite.config.ts` is picked up and `stop()` closes it with no child left behind.
 */

import { once } from "node:events";
import { createServer as createNetServer } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { createServer } from "vite";

/** How long a cold Vite start may take before giving up. */
const START_TIMEOUT_MS = 60_000;

/** The app's `<title>`, so a page from something else is not mistaken for this one. */
const APP_TITLE = "<title>footdash</title>";

export interface DevServer {
  /** `http://localhost:<port>`, the server's own address. */
  readonly baseUrl: string;
  readonly port: number;
  stop(): Promise<void>;
}

/** A port nothing is listening on: the OS picks one for a moment's listener. */
async function freePort(): Promise<number> {
  const server = createNetServer();
  server.listen(0, "localhost");
  await once(server, "listening");
  const address = server.address();
  server.close();
  await once(server, "close");
  if (address === null || typeof address === "string") {
    throw new Error("Could not find a free port.");
  }
  return address.port;
}

async function servesApp(baseUrl: string): Promise<boolean> {
  try {
    const response = await fetch(baseUrl, { signal: AbortSignal.timeout(1_000) });
    return (await response.text()).includes(APP_TITLE);
  } catch {
    return false;
  }
}

/** Starts the app's dev server from `root` and waits until it answers. */
export async function startDevServer(root: string): Promise<DevServer> {
  const port = await freePort();
  const baseUrl = `http://localhost:${port}`;
  console.log(`Starting the dev server on ${baseUrl}…`);
  const server = await createServer({
    root,
    logLevel: "error",
    server: { port, strictPort: true, host: "localhost" },
  });
  await server.listen();

  const stop = async (): Promise<void> => {
    await server.close();
  };

  const deadline = Date.now() + START_TIMEOUT_MS;
  while (!(await servesApp(baseUrl))) {
    if (Date.now() > deadline) {
      await stop();
      throw new Error(`The dev server did not answer within ${START_TIMEOUT_MS / 1000}s.`);
    }
    await sleep(250);
  }
  return { baseUrl, port, stop };
}
