/**
 * Puts a production build of the dashboard on a public https address, so the dashboard can be opened from any
 * device: a Cloudflare quick tunnel, which needs no account.
 *
 * This is a dev tool, not a provider. It builds this checkout (as `pnpm build`) and serves it with
 * `vite preview`, so the tunnel shows what is on disk here, committed or not; restart it after a
 * change. Not the dev server: that serves each module and each flag SVG as its own request, and the
 * quick tunnel answers such a burst with 429, leaving a blank page. `cloudflared` connects outward to Cloudflare and
 * prints a random `*.trycloudflare.com` address that forwards to it. That link bypasses
 * Cloudflare Access: anyone holding it sees the dashboard until this stops.
 */

import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { build, preview } from "vite";

const ROOT = resolve(import.meta.dirname, "../..");

/** How long Cloudflare may take to hand out an address before giving up. */
const START_TIMEOUT_MS = 60_000;

/** A quick tunnel's address: hyphenated words under trycloudflare.com. */
/**
 * Run by a separate node process: every 2 s it checks that this script (argv[1]) is alive, and
 * when it is not, stops cloudflared (argv[2]). A hard stop of this script runs none of its own
 * handlers and would leave the tunnel up, public, with nothing behind it. It exits once
 * cloudflared is gone.
 */
const WATCHDOG = `
const [parent, child] = process.argv.slice(1).map(Number);
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
setInterval(() => {
  if (!alive(child)) process.exit(0);
  if (!alive(parent)) { try { process.kill(child); } catch {} process.exit(0); }
}, 2000);
`;

const TUNNEL_URL = /https:\/\/[a-z0-9]+(?:-[a-z0-9]+)+\.trycloudflare\.com/;

/** Where `cloudflared` lands when it isn't on PATH: the no-admin install, then winget's. */
const INSTALL_LOCATIONS = [
  join(process.env.LOCALAPPDATA ?? "", "Programs", "cloudflared", "cloudflared.exe"),
  "C:\\Program Files (x86)\\cloudflared\\cloudflared.exe",
  "C:\\Program Files\\cloudflared\\cloudflared.exe",
];

function findCloudflared(): string | undefined {
  if (spawnSync("cloudflared", ["--version"]).status === 0) {
    return "cloudflared";
  }
  return INSTALL_LOCATIONS.find((path) => existsSync(path));
}

async function main(): Promise<void> {
  const cloudflared = findCloudflared();
  if (cloudflared === undefined) {
    console.error(
      "cloudflared is not installed: `winget install Cloudflare.cloudflared`, or put " +
        `cloudflared-windows-amd64.exe from its GitHub releases at ${INSTALL_LOCATIONS[0]}.`,
    );
    process.exitCode = 1;
    return;
  }

  // Vite's own API; it picks up vite.config.ts. No strictPort: a busy port moves to the next one.
  await build({ root: ROOT, logLevel: "warn" });
  const server = await preview({ root: ROOT });
  const localUrl = server.resolvedUrls?.local[0];
  if (localUrl === undefined) {
    console.error("The Vite preview server did not report a local address.");
    process.exitCode = 1;
    await server.close();
    return;
  }

  const tunnel: ChildProcess = spawn(
    cloudflared,
    ["tunnel", "--no-autoupdate", "--url", localUrl],
    {
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  const exited = once(tunnel, "exit");
  if (tunnel.pid !== undefined) {
    const watchdog = spawn(
      process.execPath,
      ["-e", WATCHDOG, String(process.pid), String(tunnel.pid)],
      {
        detached: true,
        stdio: "ignore",
        windowsHide: true,
      },
    );
    watchdog.unref();
  }

  let log = "";
  let url: string | undefined;
  const onOutput = (chunk: Buffer): void => {
    log += chunk.toString();
    if (url === undefined) {
      url = TUNNEL_URL.exec(log)?.[0];
      if (url !== undefined) {
        console.log(
          `\nThe dashboard is at ${url}\n(open to anyone with the link; Ctrl+C to stop)\n`,
        );
      }
    }
  };
  tunnel.stdout?.on("data", onOutput);
  tunnel.stderr?.on("data", onOutput);

  const stopTunnel = (): void => {
    tunnel.kill();
  };
  process.on("SIGINT", stopTunnel);
  process.on("SIGTERM", stopTunnel);
  process.on("exit", stopTunnel);
  const timeout = setTimeout(() => {
    if (url === undefined) {
      stopTunnel();
    }
  }, START_TIMEOUT_MS);

  await exited;
  clearTimeout(timeout);
  if (url === undefined) {
    console.error(`cloudflared gave no address:\n${log}`);
    process.exitCode = 1;
  }
  await server.close();
}

await main();
