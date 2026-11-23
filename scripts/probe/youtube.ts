/**
 * Probes the YouTube highlight channels: resolves a missing channel id from the
 * @handle page, then reads the channel's long-form uploads RSS feed (no key, latest ~15 videos)
 * and reports how many entries look like match highlights. A feed full of
 * Shorts pushes highlights out of its 15 entries between ingest runs.
 */

import { isHighlightTitle } from "../ingest/highlights.js";
import {
  channelFeedUrl,
  type FeedVideo,
  parseFeed,
  uulfFeedUrl,
} from "../ingest/providers/youtube/parse.js";
import type { HighlightChannelsFile } from "../lib/config.js";
import { httpGet, sleep } from "./http.js";

const GAP_MS = 300;

export type ChannelResult = {
  name: string;
  channelId: string | null;
  /** How the id was obtained, or why it is missing. */
  idSource: string;
  entries: FeedVideo[];
  error?: string;
};

/** The canonical channel URL in a channel page's HTML holds its UC… id. */
export function channelIdFromPage(html: string): string | null {
  return (
    /<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]+)"/.exec(
      html,
    )?.[1] ?? null
  );
}

export async function probeYoutube(file: HighlightChannelsFile): Promise<ChannelResult[]> {
  const results: ChannelResult[] = [];
  for (const channel of file.channels) {
    console.log(`  youtube ${channel.name}`);
    let channelId = channel.channel_id;
    let idSource = "config";
    if (channelId === null) {
      if (channel.handle === undefined) {
        results.push({
          name: channel.name,
          channelId: null,
          idSource: "no id or handle",
          entries: [],
        });
        continue;
      }
      // The consent cookie skips the EU cookie wall that otherwise replaces the page.
      const page = await httpGet(`https://www.youtube.com/@${channel.handle}`, {
        "User-Agent": "Mozilla/5.0",
        Cookie: "CONSENT=YES+1",
      });
      await sleep(GAP_MS);
      channelId = page.ok ? channelIdFromPage(page.body) : null;
      idSource =
        channelId === null ? `@${channel.handle} not resolved` : `resolved from @${channel.handle}`;
      if (channelId === null) {
        results.push({ name: channel.name, channelId: null, idSource, entries: [] });
        continue;
      }
    }

    // The long-form uploads feed is what ingest reads; the plain feed is its fallback.
    let feed = await httpGet(uulfFeedUrl(channelId));
    await sleep(GAP_MS);
    if (!feed.ok) {
      feed = await httpGet(channelFeedUrl(channelId));
      await sleep(GAP_MS);
    }
    if (!feed.ok) {
      results.push({
        name: channel.name,
        channelId,
        idSource,
        entries: [],
        error: `HTTP ${feed.status}`,
      });
      continue;
    }
    const parsed = parseFeed(feed.body);
    if (!parsed.ok) {
      results.push({ name: channel.name, channelId, idSource, entries: [], error: parsed.error });
      continue;
    }
    results.push({ name: channel.name, channelId, idSource, entries: parsed.data });
  }
  return results;
}

export function renderYoutube(results: ChannelResult[]): string {
  const lines = [
    "## YouTube channel RSS (no key)",
    "",
    "| Channel | Channel id | Entries | Shorts | Highlight-like | Newest | Oldest | Sample highlight title |",
    "|---|---|---|---|---|---|---|---|",
  ];
  for (const result of results) {
    const dates = result.entries.map((e) => e.publishedUtc.slice(0, 10)).sort();
    const highlights = result.entries.filter((e) => isHighlightTitle(e.title));
    const sample = (highlights[0]?.title ?? "").replaceAll("|", "\\|").slice(0, 70);
    const id = result.channelId === null ? `✗ ${result.idSource}` : `\`${result.channelId}\``;
    lines.push(
      `| ${result.name} | ${id} | ${result.error ?? result.entries.length} | ${
        result.entries.filter((e) => e.isShort).length
      } | ${highlights.length} | ${dates.at(-1) ?? ""} | ${dates[0] ?? ""} | ${sample} |`,
    );
  }
  lines.push(
    "",
    "- Entries: the feed holds the latest ~15 uploads. Newest − oldest is how long a highlight stays visible to RSS; ingest must poll more often than that.",
    "- Highlight-like: titles containing resumo / resumen / highlights / melhores momentos / sintesi / résumé / zusammenfassung.",
    "",
  );
  return lines.join("\n");
}
