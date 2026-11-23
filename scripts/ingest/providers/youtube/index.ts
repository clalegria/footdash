/**
 * YouTube channel feeds (no key): the network half of the highlights provider. For each
 * channel it reads the long-form uploads feed, falling back to the plain channel feed,
 * and hands back what the parser found. Any failure comes back as a value.
 */
import { httpGet, sleep } from "../../../probe/http.js";
import {
  type ChannelFetch,
  channelFeedUrl,
  type FeedVideo,
  parseFeed,
  uulfFeedUrl,
} from "./parse.js";

/** Politeness gap between requests; YouTube publishes no limit for feeds. */
const GAP_MS = 300;

/** One feed URL, read and parsed. */
async function readFeed(
  url: string,
): Promise<{ ok: true; videos: FeedVideo[] } | { ok: false; error: string }> {
  const response = await httpGet(url);
  await sleep(GAP_MS);
  if (!response.ok) return { ok: false, error: `HTTP ${response.status}` };
  const parsed = parseFeed(response.body);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  return { ok: true, videos: parsed.data };
}

/** The channels given, in order; a channel without an id is skipped. */
export async function fetchChannelFeeds(
  channels: { name: string; channel_id: string | null }[],
): Promise<ChannelFetch[]> {
  const results: ChannelFetch[] = [];
  for (const channel of channels) {
    if (channel.channel_id === null) {
      results.push({ status: "skipped", channel: channel.name, reason: "no channel_id in config" });
      continue;
    }
    try {
      let feed = await readFeed(uulfFeedUrl(channel.channel_id));
      if (!feed.ok) feed = await readFeed(channelFeedUrl(channel.channel_id));
      if (feed.ok) results.push({ status: "ok", channel: channel.name, videos: feed.videos });
      else results.push({ status: "failed", channel: channel.name, reason: feed.error });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      results.push({ status: "failed", channel: channel.name, reason: `unexpected: ${message}` });
    }
  }
  return results;
}
