/**
 * `pnpm pull-data`: downloads the live snapshot from the site into public/data/dashboard.json,
 * so local dev and the next ingest start from what is published.
 *
 * Exits 1 without writing on a non-200 or an unreadable body: CI relies on that, because an
 * ingest without the previous snapshot would lose the stale data it should carry over.
 *
 * Also downloads the standings history (private, so through the R2 API with the keys) into
 * state/standings-history.json. Without keys (a local checkout with no .env) it is skipped;
 * any other failure exits 1, so CI never starts the history over by accident.
 */
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseFeedsSnapshot } from "../feeds/schema.js";
import { parseSnapshot } from "../ingest/snapshotSchema.js";
import { parseStandingsHistory } from "../ingest/standingsHistory.js";
import { getObject, HISTORY_KEY } from "../lib/r2.js";

const SOURCE_URL = "https://footdash.clalegria.dev/data/dashboard.json";
const FEEDS_URL = "https://footdash.clalegria.dev/data/feeds.json";
const FEEDS_PATH = join(import.meta.dirname, "..", "..", "public", "data", "feeds.json");
const SNAPSHOT_PATH = join(import.meta.dirname, "..", "..", "public", "data", "dashboard.json");
const HISTORY_PATH = join(import.meta.dirname, "..", "..", "state", "standings-history.json");

// CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_R2_TOKEN come from .env locally; CI uses secrets.
const ENV_PATH = join(import.meta.dirname, "..", "..", ".env");
if (existsSync(ENV_PATH)) process.loadEnvFile(ENV_PATH);

// Returns false on a failure that must stop CI; a missing object is a fresh start, not a failure.
async function pullHistory(): Promise<boolean> {
  if (!process.env.CLOUDFLARE_ACCOUNT_ID || !process.env.CLOUDFLARE_R2_TOKEN) {
    console.log("pull-data: no R2 keys in .env: standings history not pulled");
    return true;
  }
  try {
    const text = await getObject(HISTORY_KEY);
    if (text === null) {
      // Nothing stored yet: the ingest starts a new history.
      rmSync(HISTORY_PATH, { force: true });
      console.log(`pull-data: no ${HISTORY_KEY} in R2 yet: the ingest starts one`);
      return true;
    }
    if (parseStandingsHistory(text) === null) {
      console.error(`pull-data: ${HISTORY_KEY} is not a standings history: not written`);
      return false;
    }
    mkdirSync(dirname(HISTORY_PATH), { recursive: true });
    writeFileSync(HISTORY_PATH, text.endsWith("\n") ? text : `${text}\n`);
    console.log("pulled state/standings-history.json");
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`pull-data: standings history not pulled (${message})`);
    return false;
  }
}

// The feeds file is a bonus: any problem is one log line, never an exit code.
async function pullFeeds(): Promise<void> {
  try {
    const response = await fetch(FEEDS_URL, { cache: "no-store" });
    if (response.status !== 200) {
      console.log(`pull-data: ${FEEDS_URL} answered ${response.status}: feeds not pulled`);
      return;
    }
    const text = await response.text();
    const feeds = parseFeedsSnapshot(text);
    if (feeds === null) {
      console.log("pull-data: the downloaded feeds body is not a feeds snapshot: not pulled");
      return;
    }
    mkdirSync(dirname(FEEDS_PATH), { recursive: true });
    writeFileSync(FEEDS_PATH, text.endsWith("\n") ? text : `${text}\n`);
    console.log(`pulled public/data/feeds.json: generatedUtc ${feeds.generatedUtc}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.log(`pull-data: feeds not pulled (${message})`);
  }
}

// Sets the exit code and returns rather than process.exit(): exiting with a fetch still
// closing crashes Node on Windows.
async function main(): Promise<void> {
  const response = await fetch(SOURCE_URL, { cache: "no-store" });
  const text = await response.text();
  if (response.status !== 200) {
    console.error(`pull-data: ${SOURCE_URL} answered ${response.status}: nothing written`);
    process.exitCode = 1;
    return;
  }
  const snapshot = parseSnapshot(text);
  if (snapshot === null) {
    console.error("pull-data: the downloaded body is not a snapshot: nothing written");
    process.exitCode = 1;
    return;
  }

  mkdirSync(dirname(SNAPSHOT_PATH), { recursive: true });
  writeFileSync(SNAPSHOT_PATH, text.endsWith("\n") ? text : `${text}\n`);
  console.log(
    `pulled public/data/dashboard.json: generatedUtc ${snapshot.generatedUtc}, ` +
      `checkedUtc ${snapshot.checkedUtc ?? "(none)"}`,
  );
  if (!(await pullHistory())) process.exitCode = 1;
  await pullFeeds();
}

await main();
