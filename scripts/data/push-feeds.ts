/**
 * `pnpm push-feeds`: uploads public/data/feeds.json to R2 as feeds.json, the object the
 * site serves as /data/feeds.json. No rollback copy: the next run rewrites it.
 *
 * Exits 1, uploading nothing, when the file is missing or is not a feeds snapshot.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseFeedsSnapshot } from "../feeds/schema.js";
import { putObject } from "../lib/r2.js";

const ROOT = join(import.meta.dirname, "..", "..");
const FEEDS_PATH = join(ROOT, "public", "data", "feeds.json");
const FEEDS_KEY = "feeds.json";

// CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_R2_TOKEN come from .env locally; CI uses secrets.
const ENV_PATH = join(ROOT, ".env");
if (existsSync(ENV_PATH)) process.loadEnvFile(ENV_PATH);

// Sets the exit code and returns rather than process.exit(): exiting with a fetch still
// closing crashes Node on Windows.
async function main(): Promise<void> {
  if (!existsSync(FEEDS_PATH)) {
    console.error("push-feeds: public/data/feeds.json does not exist: nothing uploaded");
    process.exitCode = 1;
    return;
  }
  const text = readFileSync(FEEDS_PATH, "utf8");
  const snapshot = parseFeedsSnapshot(text);
  if (snapshot === null) {
    console.error("push-feeds: public/data/feeds.json is not a feeds snapshot: nothing uploaded");
    process.exitCode = 1;
    return;
  }
  try {
    await putObject(FEEDS_KEY, text);
    console.log(`uploaded ${FEEDS_KEY} (generatedUtc ${snapshot.generatedUtc})`);
  } catch (error) {
    console.error(`push-feeds: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}

await main();
