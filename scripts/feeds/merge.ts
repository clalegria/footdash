/**
 * Pure rules of a feeds run: which items a source shows, and what to do with a source that
 * succeeded or failed given the previous file. No network, no files.
 */
import type { FeedItem, FeedSource, FeedsSnapshot } from "../../src/model.js";
import type { FeedSourceConfig } from "../lib/config.js";
import type { RawItem } from "./parse.js";

/** Items kept per source; the view shows fewer. */
export const MAX_ITEMS_PER_SOURCE = 10;

/** True when `text` contains any of the words, ignoring case. */
function containsAny(text: string, words: string[]): boolean {
  const lower = text.toLowerCase();
  return words.some((word) => word !== "" && lower.includes(word.toLowerCase()));
}

/** Drops the items a source's exclude_* settings name, and, in a news column, not_football titles. */
export function applyFilters(
  items: RawItem[],
  source: FeedSourceConfig,
  notFootball: string[] = [],
): RawItem[] {
  const isNews = source.column === "pt-news" || source.column === "en-news";
  return items.filter((item) => {
    if (isNews && containsAny(item.title, notFootball)) return false;
    if (item.categories.some((category) => containsAny(category, source.exclude_categories))) {
      return false;
    }
    if (containsAny(item.title, source.exclude_title)) return false;
    if (containsAny(item.url, source.exclude_url)) return false;
    return true;
  });
}

/** Filtered, newest first, capped, as the output items (without the filter-only fields). */
export function selectItems(
  items: RawItem[],
  source: FeedSourceConfig,
  notFootball: string[] = [],
): FeedItem[] {
  // BBC lists some stories twice under different links; the newest copy of a title is kept.
  const seen = new Set<string>();
  return applyFilters(items, source, notFootball)
    .sort((a, b) => b.publishedUtc.localeCompare(a.publishedUtc))
    .filter((item) => {
      if (seen.has(item.title)) return false;
      seen.add(item.title);
      return true;
    })
    .slice(0, MAX_ITEMS_PER_SOURCE)
    .map((item) => {
      const out: FeedItem = { title: item.title, url: item.url, publishedUtc: item.publishedUtc };
      if (item.imageUrl !== undefined) out.imageUrl = item.imageUrl;
      if (item.durationSeconds !== undefined) out.durationSeconds = item.durationSeconds;
      return out;
    });
}

/**
 * What reading one source came to; a failure is a value, never a throw. `note` says how a
 * success was reached, for the log line only.
 */
export type SourceOutcome =
  | { ok: true; items: RawItem[]; note?: string }
  | { ok: false; error: string };

/** The source's entry for the new file, and the log line for it. null = left out of the file. */
export function mergeSource(
  source: FeedSourceConfig,
  outcome: SourceOutcome,
  previous: FeedSource | undefined,
  nowUtc: string,
  notFootball: string[] = [],
): { entry: FeedSource | null; line: string } {
  if (outcome.ok) {
    const items = selectItems(outcome.items, source, notFootball);
    const entry: FeedSource = {
      id: source.id,
      name: source.name,
      column: source.column,
      items,
      lastSuccessUtc: nowUtc,
      stale: false,
    };
    if (source.spotify_show !== undefined) entry.spotifyShowId = source.spotify_show;
    const note = outcome.note === undefined ? "" : `, ${outcome.note}`;
    return { entry, line: `${source.name}: ${items.length} items${note}` };
  }
  if (previous !== undefined) {
    const entry: FeedSource = {
      id: source.id,
      name: source.name,
      column: source.column,
      items: previous.items,
      lastSuccessUtc: previous.lastSuccessUtc,
      stale: true,
    };
    if (source.spotify_show !== undefined) entry.spotifyShowId = source.spotify_show;
    const kept = `kept ${previous.items.length} stale items`;
    return { entry, line: `${source.name}: FAILED (${outcome.error}), ${kept}` };
  }
  const left = "no previous items, left out";
  return { entry: null, line: `${source.name}: FAILED (${outcome.error}), ${left}` };
}

/** The whole file: config order, sources no longer in config dropped. */
export function buildSnapshot(
  sources: FeedSourceConfig[],
  outcomes: Map<string, SourceOutcome>,
  previous: FeedsSnapshot | null,
  nowUtc: string,
  notFootball: string[] = [],
): { snapshot: FeedsSnapshot; lines: string[] } {
  const entries: FeedSource[] = [];
  const lines: string[] = [];
  for (const source of sources) {
    const outcome = outcomes.get(source.id) ?? { ok: false as const, error: "not read" };
    const before = previous?.sources.find((s) => s.id === source.id);
    const merged = mergeSource(source, outcome, before, nowUtc, notFootball);
    lines.push(merged.line);
    if (merged.entry !== null) entries.push(merged.entry);
  }
  return { snapshot: { generatedUtc: nowUtc, sources: entries }, lines };
}
