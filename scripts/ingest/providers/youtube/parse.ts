/**
 * Pure half of the YouTube provider: feed and Data API URLs, the parser for a channel's
 * Atom feed and the parser for a playlistItems.list page. No network here; the fetching is
 * in index.ts. Each entry becomes a validated FeedVideo; a bad entry is dropped, a
 * document that is not a feed or a page is an error.
 */
import { z } from "zod";
import type { Parsed } from "../../types.js";

/** One video of a feed, as the rest of the ingest sees it. */
export type FeedVideo = {
  /** YouTube's 11-character video id. */
  id: string;
  /** XML entities already decoded. */
  title: string;
  /** UTC ISO string in "…Z" form. */
  publishedUtc: string;
  isShort: boolean;
};

/** What one channel's fetch came to; a failure is a value, never a throw. */
export type ChannelFetch =
  | { status: "ok"; channel: string; videos: FeedVideo[]; note?: string }
  | { status: "failed"; channel: string; reason: string }
  | { status: "skipped"; channel: string; reason: string };

const FEEDS = "https://www.youtube.com/feeds/videos.xml";

/**
 * The channel's long-form uploads playlist: its id is the channel id with "UC" swapped
 * for "UULF". Shorts are not in it, so they cannot push match highlights out of the feed.
 */
export function uulfPlaylistId(channelId: string): string {
  return `UULF${channelId.replace(/^UC/, "")}`;
}

/** The RSS feed of the long-form uploads playlist (latest 15 videos). */
export function uulfFeedUrl(channelId: string): string {
  return `${FEEDS}?playlist_id=${uulfPlaylistId(channelId)}`;
}

const PLAYLIST_ITEMS = "https://www.googleapis.com/youtube/v3/playlistItems";

/** One page (50 items) of the Data API's playlist listing. The key goes in a header, never here. */
export function playlistItemsUrl(playlistId: string, pageToken: string | null): string {
  const base = `${PLAYLIST_ITEMS}?part=snippet,contentDetails&maxResults=50&playlistId=${playlistId}`;
  return pageToken === null ? base : `${base}&pageToken=${encodeURIComponent(pageToken)}`;
}

/** The plain channel feed (latest ~15 uploads, Shorts included): the fallback. */
export function channelFeedUrl(channelId: string): string {
  return `${FEEDS}?channel_id=${channelId}`;
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

/** Decodes the five named XML entities and numeric ones (&#39; and &#x27;). */
export function decodeXml(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-z]+);/g, (whole, body: string) => {
    if (body.startsWith("#")) {
      const code = body.startsWith("#x")
        ? Number.parseInt(body.slice(2), 16)
        : Number(body.slice(1));
      return Number.isInteger(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : whole;
    }
    return NAMED_ENTITIES[body] ?? whole;
  });
}

/** "2026-11-21T22:00:00+00:00" → "2026-11-21T22:00:00Z"; "" when it is not a date. */
function toUtcZ(raw: string): string {
  const time = Date.parse(raw);
  if (Number.isNaN(time)) return "";
  return new Date(time).toISOString().replace(".000Z", "Z");
}

const feedVideoSchema = z.object({
  id: z.string().regex(/^[\w-]{11}$/),
  title: z.string().min(1),
  publishedUtc: z.iso.datetime(),
  isShort: z.boolean(),
});

/** The text of the first <tag> in a block, or "" when absent. */
function tagText(block: string, tag: string): string {
  const found = new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(block);
  return found?.[1] ?? "";
}

/**
 * Reads every <entry> of a channel feed. Anything without a <feed> element (an HTML
 * error page, say) is a failure; an entry that does not validate is dropped.
 */
export function parseFeed(xml: string): Parsed<FeedVideo[]> {
  if (!/<feed[\s>]/.test(xml)) return { ok: false, error: "response is not an Atom feed" };
  const videos: FeedVideo[] = [];
  for (const entry of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const block = entry[1] ?? "";
    const candidate = {
      id: tagText(block, "yt:videoId"),
      title: decodeXml(tagText(block, "title")),
      publishedUtc: toUtcZ(tagText(block, "published")),
      isShort: /<link rel="alternate" href="https:\/\/www\.youtube\.com\/shorts\//.test(block),
    };
    const checked = feedVideoSchema.safeParse(candidate);
    if (checked.success) videos.push(checked.data);
  }
  return { ok: true, data: videos };
}

/** The fields of a playlistItems.list item that the parser reads. */
const playlistItemSchema = z.object({
  snippet: z.object({ title: z.string() }),
  contentDetails: z.object({
    videoId: z.string(),
    // Missing on a private or deleted video.
    videoPublishedAt: z.string().optional(),
  }),
});

const playlistPageSchema = z.object({
  nextPageToken: z.string().optional(),
  items: z.array(z.unknown()),
});

/** One page of playlistItems.list: its videos and the token of the next page, if any. */
export type PlaylistPage = { videos: FeedVideo[]; nextPageToken: string | null };

/**
 * Reads one page of playlistItems.list. A page that is not in that shape is an error; an
 * item that does not validate (a private or deleted video has no videoPublishedAt) is
 * dropped. The playlist is UULF, so nothing in it is a Short.
 */
export function parsePlaylistPage(json: unknown): Parsed<PlaylistPage> {
  const page = playlistPageSchema.safeParse(json);
  if (!page.success) return { ok: false, error: "response is not a playlist page" };
  const videos: FeedVideo[] = [];
  for (const raw of page.data.items) {
    const item = playlistItemSchema.safeParse(raw);
    if (!item.success) continue;
    const published = item.data.contentDetails.videoPublishedAt;
    if (published === undefined) continue;
    const candidate = {
      id: item.data.contentDetails.videoId,
      title: item.data.snippet.title,
      publishedUtc: toUtcZ(published),
      isShort: false,
    };
    const checked = feedVideoSchema.safeParse(candidate);
    if (checked.success) videos.push(checked.data);
  }
  return { ok: true, data: { videos, nextPageToken: page.data.nextPageToken ?? null } };
}

/** Pages are 50 videos; 10 pages is 500, far beyond keep_days of any channel followed. */
export const MAX_PAGES = 10;

/**
 * Whether to ask for the next page: there is one, we are under MAX_PAGES, and the page's
 * oldest video is not already older than the cutoff (the API lists newest first).
 */
export function shouldFetchNextPage(
  page: PlaylistPage,
  cutoffUtc: string,
  pagesSoFar: number,
): boolean {
  if (page.nextPageToken === null) return false;
  if (pagesSoFar >= MAX_PAGES) return false;
  const times = page.videos.map((video) => video.publishedUtc).sort();
  const oldest = times[0];
  if (oldest !== undefined && oldest < cutoffUtc) return false;
  return true;
}
