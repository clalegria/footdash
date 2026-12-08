/**
 * `pnpm feeds`: reads every source of config/feeds.yaml (news and podcast RSS, YouTube
 * channels) into public/data/feeds.json. A source that fails keeps its previous items,
 * marked stale; one with no previous items is left out. Never calls ESPN.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { loadFeeds } from "../lib/config.js";
import { buildSnapshot, type SourceOutcome } from "./merge.js";
import { readNewsSource, readYoutubeSource } from "./providers/index.js";
import { parseFeedsSnapshot } from "./schema.js";

const ROOT = join(import.meta.dirname, "..", "..");
const FEEDS_PATH = join(ROOT, "public", "data", "feeds.json");

// YOUTUBE_API_KEY comes from .env locally; CI uses a secret.
const ENV_PATH = join(ROOT, ".env");
if (existsSync(ENV_PATH)) process.loadEnvFile(ENV_PATH);

async function main(): Promise<void> {
  const { sources, not_football: notFootball } = loadFeeds();
  const apiKey = process.env.YOUTUBE_API_KEY ? process.env.YOUTUBE_API_KEY : null;
  const previous = existsSync(FEEDS_PATH)
    ? parseFeedsSnapshot(readFileSync(FEEDS_PATH, "utf8"))
    : null;

  const outcomes = new Map<string, SourceOutcome>();
  for (const source of sources) {
    try {
      if (source.url !== undefined) {
        outcomes.set(source.id, await readNewsSource(source.url));
      } else if (source.channel_id !== undefined) {
        outcomes.set(
          source.id,
          await readYoutubeSource(source.channel_id, apiKey, source.max_minutes),
        );
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      outcomes.set(source.id, { ok: false, error: `unexpected: ${message}` });
    }
  }

  const now = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const { snapshot, lines } = buildSnapshot(sources, outcomes, previous, now, notFootball);
  for (const line of lines) console.log(line);

  mkdirSync(dirname(FEEDS_PATH), { recursive: true });
  writeFileSync(FEEDS_PATH, `${JSON.stringify(snapshot, null, 2)}\n`);
  console.log(
    `wrote public/data/feeds.json: ${snapshot.sources.length} of ${sources.length} sources`,
  );
}

await main();
