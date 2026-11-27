/**
 * Renders the dashboard's screens to PNGs, for Claude to read and look at.
 *
 * Every variant (a viewport) gets its own fresh browser context and walks `STEPS`,
 * capturing each screen full-page. Arguments narrow it: step names capture only
 * those (the walk still clicks through the steps before them, and stops after the
 * last), and `--phone` or `--desktop` only those variants (both by default).
 * `--laptop` and `--wide` run only when asked. The theme is dark; `--light` is a
 * modifier, not a variant, and appends `-light` to the file names.
 *
 * **Privacy is the hard rule here.** The browser is Playwright's own bundled
 * Chromium (never an installed Chrome: no `channel`), every context is a
 * throwaway one with no user-data dir, and any request for a host other than
 * localhost is aborted.
 *
 * **The same run every time.** The dashboard measures everything from `new Date()`
 * at load, so the page's clock is fixed at the snapshot's own `generatedUtc`: the
 * calendar shows the week the snapshot was made for, whatever day this runs.
 */

import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { type Browser, type BrowserContext, chromium, type Page } from "playwright";
import { startDevServer } from "./server.js";
import { STEPS } from "./steps.js";

const ROOT = resolve(import.meta.dirname, "../..");
const OUT_DIR = resolve(import.meta.dirname, "out");
const SNAPSHOT = join(ROOT, "public/data/dashboard.json");

/** Where `src/lib/theme.ts` remembers the theme. */
const THEME_KEY = "footdash-theme";

const VIEWPORTS = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 } },
  laptop: { viewport: { width: 1024, height: 768 } },
  wide: { viewport: { width: 2560, height: 1440 } },
} as const;

type DeviceName = keyof typeof VIEWPORTS;
const DEFAULT_DEVICES: readonly DeviceName[] = ["phone", "desktop"];

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

function isLocal(url: string): boolean {
  return LOCAL_HOSTS.has(new URL(url).hostname);
}

/** The snapshot's own time, which the page's clock is set to. */
function snapshotTime(): Date {
  const parsed: unknown = JSON.parse(readFileSync(SNAPSHOT, "utf8"));
  const generatedUtc =
    typeof parsed === "object" && parsed !== null && "generatedUtc" in parsed
      ? parsed.generatedUtc
      : undefined;
  if (typeof generatedUtc !== "string") {
    throw new Error(`${SNAPSHOT} has no generatedUtc string.`);
  }
  const time = new Date(generatedUtc);
  if (Number.isNaN(time.getTime())) {
    throw new Error(`${SNAPSHOT} has an unreadable generatedUtc: ${generatedUtc}.`);
  }
  return time;
}

async function openContext(
  browser: Browser,
  device: (typeof VIEWPORTS)[DeviceName],
  baseUrl: string,
  light: boolean,
): Promise<BrowserContext> {
  const context = await browser.newContext({
    ...device,
    baseURL: baseUrl,
    colorScheme: light ? "light" : "dark",
    reducedMotion: "reduce",
  });
  const blockedHosts = new Set<string>();
  await context.route("**/*", (route) => {
    const { hostname } = new URL(route.request().url());
    if (LOCAL_HOSTS.has(hostname)) {
      return route.continue();
    }
    // One warning per host: the crests alone are hundreds of requests.
    if (!blockedHosts.has(hostname)) {
      blockedHosts.add(hostname);
      console.warn(`  blocking requests off localhost, e.g. ${route.request().url()}`);
    }
    return route.abort();
  });
  if (light) {
    await context.addInitScript((key) => {
      try {
        localStorage.setItem(key, "light");
      } catch {
        // The app falls back to dark; the picture will show it.
      }
    }, THEME_KEY);
  }
  return context;
}

/** Fonts loaded and a frame painted, so the picture is of the finished screen. */
async function settle(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
  if ((await page.locator("vite-error-overlay").count()) > 0) {
    throw new Error("Vite is showing an error overlay.");
  }
}

/** What the command line asks for: which steps and viewports, and the theme. */
function selection(args: readonly string[]) {
  const flags = args.filter((arg) => arg.startsWith("--") && arg !== "--");
  const names = args.filter((arg) => !arg.startsWith("--"));
  const known = new Set(STEPS.map((step) => step.name));
  const devices = Object.keys(VIEWPORTS) as DeviceName[];
  const unknown = [
    ...names.filter((name) => !known.has(name)),
    ...flags.filter(
      (flag) => flag !== "--light" && !devices.some((device) => flag === `--${device}`),
    ),
  ];
  if (unknown.length > 0) {
    const variants = [...devices.map((device) => `--${device}`), "--light"].join(", ");
    throw new Error(
      `Unknown: ${unknown.join(", ")}. Steps: ${[...known].join(", ")}. Variants: ${variants}.`,
    );
  }
  const asked = devices.filter((device) => flags.includes(`--${device}`));
  return {
    steps: names.length > 0 ? new Set(names) : known,
    devices: asked.length > 0 ? asked : DEFAULT_DEVICES,
    light: flags.includes("--light"),
  };
}

async function main(): Promise<void> {
  const wanted = selection(process.argv.slice(2));
  const last = STEPS.findLastIndex((step) => wanted.steps.has(step.name));
  const now = snapshotTime();
  console.log(`Clock fixed at ${now.toISOString()} (the snapshot's generatedUtc).`);
  rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(OUT_DIR, { recursive: true });

  const server = await startDevServer(ROOT);
  const written: string[] = [];
  const skipped: string[] = [];
  const problems: string[] = [];
  const browser = await chromium.launch({ headless: true });
  try {
    for (const variant of wanted.devices) {
      console.log(`Capturing ${variant}${wanted.light ? " (light)" : ""}…`);
      const context = await openContext(browser, VIEWPORTS[variant], server.baseUrl, wanted.light);
      const page = await context.newPage();
      page.on("pageerror", (error) => {
        problems.push(`${variant}: page error: ${error.message}`);
      });
      page.on("console", (message) => {
        // A request this tool aborted off localhost fails by design: not a problem.
        const failedUrl = message.location().url;
        const offLocalhost = failedUrl.startsWith("http") && !isLocal(failedUrl);
        if (message.type() === "error" && !offLocalhost) {
          problems.push(`${variant}: console error: ${message.text()}`);
        }
      });
      try {
        await page.clock.setFixedTime(now);
        await page.goto("/");
        for (const [index, step] of STEPS.slice(0, last + 1).entries()) {
          const reason = await step.reach(page, { name: variant, phone: variant === "phone" });
          if (!wanted.steps.has(step.name)) {
            continue;
          }
          if (reason !== undefined) {
            skipped.push(`${step.name} (${variant}): ${reason}`);
            continue;
          }
          await settle(page);
          const suffix = wanted.light ? "-light" : "";
          const file = `${String(index + 1).padStart(2, "0")}-${step.name}-${variant}${suffix}.png`;
          await page.screenshot({
            path: join(OUT_DIR, file),
            fullPage: true,
            animations: "disabled",
          });
          written.push(file);
        }
      } catch (error) {
        problems.push(`${variant}: ${error instanceof Error ? error.message : String(error)}`);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
    await server.stop();
  }

  console.log(`\n${written.length} screenshots in ${OUT_DIR}:`);
  for (const file of written) {
    console.log(`  ${file}`);
  }
  for (const note of skipped) {
    console.log(`  skipped ${note}`);
  }
  if (problems.length > 0) {
    console.warn(`\n${problems.length} problems:`);
    for (const problem of problems) {
      console.warn(`  ${problem}`);
    }
    process.exitCode = 1;
  }
}

await main();
