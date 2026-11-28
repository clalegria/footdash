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

function fail(message: string): never {
  console.error(`pull-data: ${message}`);
  process.exit(1);
}

const response = await fetch(SOURCE_URL, { cache: "no-store" });
if (response.status !== 200) fail(`${SOURCE_URL} answered ${response.status}: nothing written`);
const text = await response.text();
const snapshot = parseSnapshot(text);
if (snapshot === null) fail("the downloaded body is not a snapshot: nothing written");

mkdirSync(dirname(SNAPSHOT_PATH), { recursive: true });
writeFileSync(SNAPSHOT_PATH, text.endsWith("\n") ? text : `${text}\n`);
console.log(
  `pulled public/data/dashboard.json: generatedUtc ${snapshot.generatedUtc}, ` +
    `checkedUtc ${snapshot.checkedUtc ?? "(none)"}`,
);
