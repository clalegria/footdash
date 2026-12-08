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
 *
 * `--stop` (`pnpm tunnel:stop`) stops a running tunnel, and every start stops the previous one
 * first. Killing the process that launched `pnpm tunnel` is not enough on Windows: the
 * processes it started keep running, tunnel included. So the running tunnel writes its process
 * ids to PID_FILE, and a stop kills those.
 */

import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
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

/** The running tunnel's process ids: this script's and cloudflared's. */
const PID_FILE = join(tmpdir(), "footdash-tunnel.json");

type RunningTunnel = { script: number; cloudflared: number };

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** Stops the tunnel PID_FILE names, if it is still running. True when one was stopped. */
function stopRunningTunnel(): boolean {
  if (!existsSync(PID_FILE)) return false;
  let running: RunningTunnel | undefined;
  try {
    running = JSON.parse(readFileSync(PID_FILE, "utf8")) as RunningTunnel;
  } catch {
    running = undefined;
  }
  rmSync(PID_FILE, { force: true });
  if (running === undefined) return false;
  let stopped = false;
  // cloudflared first: once it is gone the link is dead, whatever happens to the script.
  for (const pid of [running.cloudflared, running.script]) {
    if (pid !== process.pid && isAlive(pid)) {
      process.kill(pid);
      stopped = true;
    }
  }
  return stopped;
}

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
  if (process.argv.includes("--stop")) {
    console.log(stopRunningTunnel() ? "Tunnel stopped." : "No tunnel was running.");
    return;
  }
  if (stopRunningTunnel()) {
    console.log("Stopped the tunnel that was already running.");
  }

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
    const running: RunningTunnel = { script: process.pid, cloudflared: tunnel.pid };
    writeFileSync(PID_FILE, JSON.stringify(running));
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
  // Only this tunnel's file: a newer tunnel may have written its own since.
  try {
    const running = JSON.parse(readFileSync(PID_FILE, "utf8")) as RunningTunnel;
    if (running.script === process.pid) rmSync(PID_FILE, { force: true });
  } catch {
    // No file, or not ours to read: nothing to clean up.
  }
}

await main();
