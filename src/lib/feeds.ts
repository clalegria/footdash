/**
 * Loading and picking from /data/feeds.json, whose shape is `FeedsSnapshot` in src/model.ts.
 * Written by `pnpm feeds`; the browser only ever reads that file, never the sources.
 */
import { z } from "zod";
import type { FeedColumnId, FeedItem, FeedSource, FeedsSnapshot } from "../model.js";

export const FEEDS_URL = "/data/feeds.json";

/** A column shows at most this many items in all. */
export const MAX_ITEMS_PER_COLUMN = 10;

/** One source fills at most this many of a column, so a busy outlet cannot crowd out the rest. */
export const MAX_ITEMS_PER_SOURCE = 3;

/** A missed hourly run or two is not worth a warning under a column. */
export const STALE_NOTE_AFTER_HOURS = 6;

/** The columns, in display order. */
export const FEED_COLUMNS: FeedColumnId[] = ["pt-news", "en-news", "podcasts", "youtube"];

/** An item with the name of the source it came from. */
export type PickedItem = FeedItem & { sourceName: string; spotifyShowId?: string };

/** Where an item links: `newTab` is false for the spotify: scheme, which a new tab would leave blank. */
export type ItemLink = { href: string; newTab: boolean };

/**
 * A podcast item of a Spotify-linked source opens the show in the Spotify app: on a phone the
 * https link (the app takes it over), on desktop the spotify: link (the browser hands it to
 * the desktop app). Any other item opens its own page.
 */
export function itemLink(item: PickedItem, isPhone: boolean): ItemLink {
  if (item.spotifyShowId === undefined) {
    return { href: item.url, newTab: true };
  }
  if (isPhone) {
    return { href: `https://open.spotify.com/show/${item.spotifyShowId}`, newTab: true };
  }
  return { href: `spotify:show:${item.spotifyShowId}`, newTab: false };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Light shape check, like the dashboard snapshot: inner rows are trusted to `pnpm feeds`. */
function looksLikeFeeds(value: unknown): boolean {
  return isObject(value) && typeof value.generatedUtc === "string" && Array.isArray(value.sources);
}

const feedsSchema = z.custom<FeedsSnapshot>(looksLikeFeeds, "not a feeds snapshot");

/** Validates parsed JSON; throws if it is not a feeds snapshot. */
export function parseFeeds(json: unknown): FeedsSnapshot {
  return feedsSchema.parse(json);
}

/** Fetches and validates the feeds. Rejects on a missing file or a bad shape. */
export async function loadFeeds(): Promise<FeedsSnapshot> {
  const response = await fetch(FEEDS_URL, { cache: "no-cache" });
  if (!response.ok) {
    throw new Error(`${FEEDS_URL}: HTTP ${response.status}`);
  }
  const json: unknown = await response.json();
  return parseFeeds(json);
}

/**
 * A column's items from all its sources, newest first: at most MAX_ITEMS_PER_SOURCE from
 * any one source (its newest), MAX_ITEMS_PER_COLUMN in all.
 */
export function pickColumn(sources: FeedSource[], column: FeedColumnId): PickedItem[] {
  const picked: PickedItem[] = [];
  for (const source of sources) {
    if (source.column !== column) {
      continue;
    }
    const newest = [...source.items].sort((a, b) => b.publishedUtc.localeCompare(a.publishedUtc));
    for (const item of newest.slice(0, MAX_ITEMS_PER_SOURCE)) {
      const entry: PickedItem = { ...item, sourceName: source.name };
      if (source.spotifyShowId !== undefined) entry.spotifyShowId = source.spotifyShowId;
      picked.push(entry);
    }
  }
  picked.sort((a, b) => b.publishedUtc.localeCompare(a.publishedUtc));
  return picked.slice(0, MAX_ITEMS_PER_COLUMN);
}

/**
 * The names of the column's sources whose latest run failed and that have not been read for
 * STALE_NOTE_AFTER_HOURS or more.
 */
export function staleSourceNames(sources: FeedSource[], column: FeedColumnId, now: Date): string[] {
  const cutoff = now.getTime() - STALE_NOTE_AFTER_HOURS * 60 * 60 * 1000;
  return sources
    .filter((s) => s.column === column && s.stale && Date.parse(s.lastSuccessUtc) <= cutoff)
    .map((s) => s.name);
}
