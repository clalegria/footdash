/**
 * `pnpm pull-data`: downloads the live snapshot from the site into public/data/dashboard.json,
 * so local dev and the next ingest start from what is published.
 *
 * Exits 1 without writing on a non-200 or an unreadable body: CI relies on that, because an
 * ingest without the previous snapshot would lose the stale data it should carry over.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseSnapshot } from "../ingest/snapshotSchema.js";

const SOURCE_URL = "https://footdash.clalegria.dev/data/dashboard.json";
const SNAPSHOT_PATH = join(import.meta.dirname, "..", "..", "public", "data", "dashboard.json");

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
}

await main();
