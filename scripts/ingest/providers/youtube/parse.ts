/**
 * Pure half of the YouTube provider: feed URLs and the parser for a channel's Atom
 * feed. No network here; the fetching is in index.ts. Each <entry> becomes a
 * validated FeedVideo; a bad entry is dropped, a document that is not a feed is an error.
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
  | { status: "ok"; channel: string; videos: FeedVideo[] }
  | { status: "failed"; channel: string; reason: string }
  | { status: "skipped"; channel: string; reason: string };

const FEEDS = "https://www.youtube.com/feeds/videos.xml";

/**
 * The channel's long-form uploads playlist: its id is the channel id with "UC" swapped
 * for "UULF". Shorts are not in it, so they cannot push match highlights out of the feed.
 */
export function uulfFeedUrl(channelId: string): string {
  const uploadsId = `UULF${channelId.replace(/^UC/, "")}`;
  return `${FEEDS}?playlist_id=${uploadsId}`;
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
