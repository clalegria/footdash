/**
 * `pnpm push-data`: uploads public/data/dashboard.json to R2 as the live object, then as a
 * dated copy under snapshots/ for rollback (an R2 lifecycle rule prunes those).
 *
 * Exits 1, uploading nothing, when the file is missing, unreadable or has no checkedUtc.
 * Then uploads state/standings-history.json, when the ingest wrote one, as the private
 * history object (no dated copy: it is its own history).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseSnapshot } from "../ingest/snapshotSchema.js";
import { parseStandingsHistory } from "../ingest/standingsHistory.js";
import { HISTORY_KEY, LIVE_KEY, putObject, rollbackKey } from "../lib/r2.js";

const ROOT = join(import.meta.dirname, "..", "..");
const SNAPSHOT_PATH = join(ROOT, "public", "data", "dashboard.json");
const HISTORY_PATH = join(ROOT, "state", "standings-history.json");

// CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_R2_TOKEN come from .env locally; CI uses secrets.
const ENV_PATH = join(ROOT, ".env");
if (existsSync(ENV_PATH)) process.loadEnvFile(ENV_PATH);

function fail(message: string): never {
  console.error(`push-data: ${message}`);
  process.exit(1);
}

if (!existsSync(SNAPSHOT_PATH)) fail("public/data/dashboard.json does not exist: nothing uploaded");
const text = readFileSync(SNAPSHOT_PATH, "utf8");
const snapshot = parseSnapshot(text);
if (snapshot === null) fail("public/data/dashboard.json is not a snapshot: nothing uploaded");
if (snapshot.checkedUtc === undefined) {
  fail("the snapshot has no checkedUtc (run pnpm ingest first): nothing uploaded");
}

try {
  await putObject(LIVE_KEY, text);
  console.log(`uploaded ${LIVE_KEY}`);
  const key = rollbackKey(snapshot.checkedUtc);
  await putObject(key, text);
  console.log(
    `uploaded ${key} (generatedUtc ${snapshot.generatedUtc}, checkedUtc ${snapshot.checkedUtc})`,
  );
  if (existsSync(HISTORY_PATH)) {
    const history = readFileSync(HISTORY_PATH, "utf8");
    if (parseStandingsHistory(history) === null) {
      console.error(
        "push-data: state/standings-history.json is not a standings history: not uploaded",
      );
      process.exitCode = 1;
    } else {
      await putObject(HISTORY_KEY, history);
      console.log(`uploaded ${HISTORY_KEY}`);
    }
  }
} catch (error) {
  // Not fail(): process.exit() with a fetch still closing crashes Node on Windows.
  console.error(`push-data: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
