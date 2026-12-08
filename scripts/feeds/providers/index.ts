/**
 * The feeds' only network code: a byte-reading GET that never throws, one news or podcast
 * feed, one YouTube channel. Every failure comes back as a value, so one broken source
 * leaves the others alone. The API key travels in a header, never in a URL, error or log.
 */
import { parseFeed, uulfFeedUrl } from "../../ingest/providers/youtube/parse.js";
import { sleep } from "../../probe/http.js";
import type { SourceOutcome } from "../merge.js";
import { decodeBytes, parseNewsFeed } from "../parse.js";
import { parseVideoDurations, videosToItems, videosUrl } from "../youtube.js";

const TIMEOUT_MS = 20_000;
/** Politeness gap between requests. */
const GAP_MS = 300;
const USER_AGENT = "footdash/1.0 (+https://footdash.clalegria.dev)";

type Text = { ok: true; text: string } | { ok: false; error: string };

/** GET as text, decoded by the response's charset (Record is ISO-8859-1); never throws. */
async function getText(url: string, extraHeaders: Record<string, string> = {}): Promise<Text> {
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, ...extraHeaders },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return { ok: false, error: `HTTP ${response.status}` };
    const bytes = new Uint8Array(await response.arrayBuffer());
    return { ok: true, text: decodeBytes(bytes, response.headers.get("content-type")) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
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

/**
 * A channel's long-form uploads feed (no Shorts). With an API key every video gets its
 * duration; a channel with max_minutes needs it, so without a key, or when the durations
 * call fails, that channel fails (the caller keeps its previous items, stale).
 */
export async function readYoutubeSource(
  channelId: string,
  apiKey: string | null,
  maxMinutes: number | undefined,
): Promise<SourceOutcome> {
  if (maxMinutes !== undefined && apiKey === null) {
    return { ok: false, error: "max_minutes needs YOUTUBE_API_KEY" };
  }
  const response = await getText(uulfFeedUrl(channelId));
  if (!response.ok) return response;
  const parsed = parseFeed(response.text);
  if (!parsed.ok) return { ok: false, error: parsed.error };

  let durations = new Map<string, number>();
  if (apiKey !== null && parsed.data.length > 0) {
    const ids = parsed.data.slice(0, 50).map((video) => video.id);
    const page = await getText(videosUrl(ids), { "X-Goog-Api-Key": apiKey });
    const checked = page.ok ? parseDurationsText(page.text) : page;
    if (checked.ok && "data" in checked) durations = checked.data;
    else if (maxMinutes !== undefined) {
      const error = "error" in checked ? checked.error : "no durations";
      return { ok: false, error: `durations: ${error}` };
    }
  }
  return { ok: true, items: videosToItems(parsed.data, durations, maxMinutes) };
}
