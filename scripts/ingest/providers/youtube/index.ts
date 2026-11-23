/**
 * YouTube channel videos: the network half of the highlights provider. With an API key it
 * pages through each channel's long-form uploads playlist (Data API playlistItems.list)
 * back to a cutoff date. Without a key, or when the API fails for a channel, it reads the
 * RSS feed (the 15 latest) instead. Any failure comes back as a value.
 */
import { httpGet, parseJson, sleep } from "../../../probe/http.js";
import {
  type ChannelFetch,
  channelFeedUrl,
  type FeedVideo,
  parseFeed,
  parsePlaylistPage,
  playlistItemsUrl,
  shouldFetchNextPage,
  uulfFeedUrl,
  uulfPlaylistId,
} from "./parse.js";

/** Politeness gap between requests; YouTube publishes no limit for feeds. */
const GAP_MS = 300;

export type FetchOptions = {
  /** YouTube Data API key; null reads RSS only. */
  apiKey: string | null;
  /** UTC ISO string: the API is paged back until a page reaches videos older than this. */
  cutoffUtc: string;
};

type Read = { ok: true; videos: FeedVideo[] } | { ok: false; error: string };

/** One feed URL, read and parsed. */
async function readFeed(url: string): Promise<Read> {
  const response = await httpGet(url);
  await sleep(GAP_MS);
  if (!response.ok) return { ok: false, error: `HTTP ${response.status}` };
  const parsed = parseFeed(response.body);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  return { ok: true, videos: parsed.data };
}

/** The UULF feed, then the plain channel feed. */
async function readRss(channelId: string): Promise<Read> {
  const feed = await readFeed(uulfFeedUrl(channelId));
  if (feed.ok) return feed;
  return readFeed(channelFeedUrl(channelId));
}

/** The uploads playlist through the Data API, newest first, until the cutoff. */
async function readApi(channelId: string, apiKey: string, cutoffUtc: string): Promise<Read> {
  const playlistId = uulfPlaylistId(channelId);
  const videos: FeedVideo[] = [];
  let pageToken: string | null = null;
  let pages = 0;
  while (true) {
    // The key travels in a header so it can never end up in a URL, error or log line.
    const response = await httpGet(playlistItemsUrl(playlistId, pageToken), {
      "X-Goog-Api-Key": apiKey,
    });
    await sleep(GAP_MS);
    const json = parseJson(response);
    if (!json.ok) return { ok: false, error: json.error };
    const page = parsePlaylistPage(json.json);
    if (!page.ok) return { ok: false, error: page.error };
    videos.push(...page.data.videos);
    pages += 1;
    if (!shouldFetchNextPage(page.data, cutoffUtc, pages)) break;
    pageToken = page.data.nextPageToken;
  }
  return { ok: true, videos };
}

/** The channels given, in order; a channel without an id is skipped. */
export async function fetchChannelFeeds(
  channels: { name: string; channel_id: string | null }[],
  options: FetchOptions,
): Promise<ChannelFetch[]> {
  const results: ChannelFetch[] = [];
  for (const channel of channels) {
    if (channel.channel_id === null) {
      results.push({ status: "skipped", channel: channel.name, reason: "no channel_id in config" });
      continue;
    }
    try {
      let note: string | undefined;
      let feed: Read | null = null;
      if (options.apiKey !== null) {
        const viaApi = await readApi(channel.channel_id, options.apiKey, options.cutoffUtc);
        if (viaApi.ok) feed = viaApi;
        else note = `via RSS (API: ${viaApi.error})`;
      }
      if (feed === null) feed = await readRss(channel.channel_id);
      if (feed.ok) {
        const ok: ChannelFetch = { status: "ok", channel: channel.name, videos: feed.videos };
        if (note !== undefined) ok.note = note;
        results.push(ok);
      } else {
        results.push({ status: "failed", channel: channel.name, reason: feed.error });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      results.push({ status: "failed", channel: channel.name, reason: `unexpected: ${message}` });
    }
  }
  return results;
}
