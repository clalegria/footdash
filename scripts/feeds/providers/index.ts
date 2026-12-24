/**
 * The feeds' only network code: a byte-reading GET that never throws, one news or podcast
 * feed, one YouTube channel. A dropped connection is retried. Every failure comes back as a
 * value, so one broken source leaves the others alone. The API key travels in a header, never
 * in a URL, error or log.
 */
import {
  type FeedVideo,
  parseFeed,
  parsePlaylistPage,
  playlistItemsUrl,
  uulfFeedUrl,
  uulfPlaylistId,
} from "../../ingest/providers/youtube/parse.js";
import type { Parsed } from "../../ingest/types.js";
import { sleep } from "../../probe/http.js";
import type { SourceOutcome } from "../merge.js";
import { decodeBytes, parseNewsFeed } from "../parse.js";
import { parseVideoDurations, videosToItems, videosUrl } from "../youtube.js";

const TIMEOUT_MS = 20_000;
/** Politeness gap between requests. */
const GAP_MS = 300;
/** Tries in all when the connection itself fails, and the wait between them. */
const ATTEMPTS = 3;
const RETRY_WAIT_MS = 3_000;
const USER_AGENT = "footdash/1.0 (+https://footdash.clalegria.dev)";

type Text = { ok: true; text: string } | { ok: false; error: string };

/** A thrown fetch error, with the cause undici hides behind "fetch failed". */
function errorText(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const cause: unknown = error.cause;
  if (typeof cause !== "object" || cause === null) return error.message;
  if ("code" in cause && typeof cause.code === "string") return `${error.message} (${cause.code})`;
  if ("message" in cause && typeof cause.message === "string" && cause.message !== "") {
    return `${error.message} (${cause.message})`;
  }
  return error.message;
}

/**
 * GET as text, decoded by the response's charset (Record is ISO-8859-1); never throws. A
 * connection that fails is tried again; an HTTP error status or our own timeout is not.
 */
async function getText(url: string, extraHeaders: Record<string, string> = {}): Promise<Text> {
  try {
    for (let attempt = 1; ; attempt++) {
      try {
        const response = await fetch(url, {
          headers: { "User-Agent": USER_AGENT, ...extraHeaders },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!response.ok) return { ok: false, error: `HTTP ${response.status}` };
        const bytes = new Uint8Array(await response.arrayBuffer());
        return { ok: true, text: decodeBytes(bytes, response.headers.get("content-type")) };
      } catch (error) {
        const timedOut = error instanceof Error && error.name === "TimeoutError";
        if (timedOut || attempt >= ATTEMPTS) return { ok: false, error: errorText(error) };
        await sleep(RETRY_WAIT_MS);
      }
    }
  } finally {
    await sleep(GAP_MS);
  }
}

/** The Data API's durations for these videos, from the response text. */
function parseDurationsText(text: string): ReturnType<typeof parseVideoDurations> {
  try {
    return parseVideoDurations(JSON.parse(text));
  } catch {
    return { ok: false, error: "response is not JSON" };
  }
}

/** A news or podcast RSS/Atom feed. */
export async function readNewsSource(url: string): Promise<SourceOutcome> {
  const response = await getText(url);
  if (!response.ok) return response;
  const parsed = parseNewsFeed(response.text);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  return { ok: true, items: parsed.data };
}

/** A channel's long-form uploads from the Data API: one page (50 videos, 1 quota unit). */
async function readUploadsFromApi(channelId: string, apiKey: string): Promise<Parsed<FeedVideo[]>> {
  const url = playlistItemsUrl(uulfPlaylistId(channelId), null);
  const response = await getText(url, { "X-Goog-Api-Key": apiKey });
  if (!response.ok) return response;
  let json: unknown;
  try {
    json = JSON.parse(response.text);
  } catch {
    return { ok: false, error: "response is not JSON" };
  }
  const page = parsePlaylistPage(json);
  if (!page.ok) return page;
  // An empty page would replace the channel's items with nothing.
  if (page.data.videos.length === 0) return { ok: false, error: "no videos in the page" };
  return { ok: true, data: page.data.videos };
}

/** The same uploads from the keyless RSS feed (latest 15). */
async function readUploadsFromRss(channelId: string): Promise<Parsed<FeedVideo[]>> {
  const response = await getText(uulfFeedUrl(channelId));
  if (!response.ok) return response;
  return parseFeed(response.text);
}

/**
 * A channel's long-form uploads (no Shorts). With an API key they come from the Data API,
 * because YouTube's RSS answers 503 for hours at a time; RSS is the fallback (noted in the
 * outcome) and the only way without a key. With a key every video also gets its duration; a
 * channel with max_minutes needs it, so without a key, or when the durations call fails,
 * that channel fails (the caller keeps its previous items, stale).
 */
export async function readYoutubeSource(
  channelId: string,
  apiKey: string | null,
  maxMinutes: number | undefined,
): Promise<SourceOutcome> {
  if (maxMinutes !== undefined && apiKey === null) {
    return { ok: false, error: "max_minutes needs YOUTUBE_API_KEY" };
  }
  const api = apiKey === null ? null : await readUploadsFromApi(channelId, apiKey);
  let videos: FeedVideo[];
  let note: string | undefined;
  if (api?.ok) {
    videos = api.data;
  } else {
    const rss = await readUploadsFromRss(channelId);
    if (!rss.ok) {
      const error = api === null ? rss.error : `${rss.error} (API: ${api.error})`;
      return { ok: false, error };
    }
    videos = rss.data;
    if (api !== null) note = `via RSS (API: ${api.error})`;
  }

  let durations = new Map<string, number>();
  if (apiKey !== null && videos.length > 0) {
    const ids = videos.slice(0, 50).map((video) => video.id);
    const page = await getText(videosUrl(ids), { "X-Goog-Api-Key": apiKey });
    const checked = page.ok ? parseDurationsText(page.text) : page;
    if (checked.ok && "data" in checked) durations = checked.data;
    else if (maxMinutes !== undefined) {
      const error = "error" in checked ? checked.error : "no durations";
      return { ok: false, error: `durations: ${error}` };
    }
  }
  const items = videosToItems(videos, durations, maxMinutes);
  return note === undefined ? { ok: true, items } : { ok: true, items, note };
}
