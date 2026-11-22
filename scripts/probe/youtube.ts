/**
 * Probes the YouTube highlight channels: resolves a missing channel id from the
 * @handle page, then reads the channel's RSS feed (no key, latest ~15 uploads)
 * and reports how many entries look like match highlights. A feed full of
 * Shorts pushes highlights out of its 15 entries between ingest runs.
 */
import type { HighlightChannelsFile } from "../lib/config.js";
import { httpGet, sleep } from "./http.js";

const GAP_MS = 300;

export type FeedEntry = { title: string; published: string; isShort: boolean };

export type ChannelResult = {
  name: string;
  channelId: string | null;
  /** How the id was obtained, or why it is missing. */
  idSource: string;
  entries: FeedEntry[];
  error?: string;
};

/** Words highlight videos use in the titles seen so far (PT, ES, IT, EN, FR, DE). */
const HIGHLIGHT_WORDS =
  /\b(resumo|resumen|highlights|melhores momentos|sintesi|résumé|zusammenfassung)\b/i;

export function looksLikeHighlight(title: string): boolean {
  return HIGHLIGHT_WORDS.test(title);
}

function decodeXml(text: string): string {
  return text
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'");
}

/** Pulls title, date and Shorts flag from each <entry> of a channel's RSS feed. */
export function parseFeed(xml: string): FeedEntry[] {
  const entries: FeedEntry[] = [];
  for (const match of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const block = match[1] ?? "";
    const title = /<title>([^<]*)<\/title>/.exec(block)?.[1] ?? "";
    const published = /<published>([^<]*)<\/published>/.exec(block)?.[1] ?? "";
    const isShort = /<link rel="alternate" href="https:\/\/www\.youtube\.com\/shorts\//.test(block);
    entries.push({ title: decodeXml(title), published, isShort });
  }
  return entries;
}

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

    const feed = await httpGet(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`);
    await sleep(GAP_MS);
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
    results.push({ name: channel.name, channelId, idSource, entries: parseFeed(feed.body) });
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
    const dates = result.entries.map((e) => e.published.slice(0, 10)).sort();
    const highlights = result.entries.filter((e) => looksLikeHighlight(e.title));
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
