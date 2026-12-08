/**
 * Pure half of the YouTube feeds: channel videos to items, Data API durations.
 * The channel feed itself is parsed by the highlights provider's parseFeed.
 */
import { z } from "zod";
import type { FeedVideo } from "../ingest/providers/youtube/parse.js";
import type { Parsed } from "../ingest/types.js";
import type { RawItem } from "./parse.js";

const VIDEOS = "https://www.googleapis.com/youtube/v3/videos";

/** videos.list for up to 50 ids (contentDetails costs 1 unit). The key goes in a header, never here. */
export function videosUrl(ids: string[]): string {
  return `${VIDEOS}?part=contentDetails&id=${ids.join(",")}`;
}

/** "PT1H2M3S" → 3723; undefined for anything else, and for "P0D"/"PT0S" (a live or premiere). */
export function parseIsoDuration(raw: string): number | undefined {
  const found = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(raw);
  if (found === null) return undefined;
  const days = Number(found[1] ?? 0);
  const hours = Number(found[2] ?? 0);
  const minutes = Number(found[3] ?? 0);
  const seconds = Number(found[4] ?? 0);
  const total = days * 86_400 + hours * 3600 + minutes * 60 + seconds;
  return total > 0 ? total : undefined;
}

const videosPageSchema = z.object({
  items: z.array(z.object({ id: z.string(), contentDetails: z.object({ duration: z.string() }) })),
});

/** A videos.list response as video id → seconds; a video with no usable duration is left out. */
export function parseVideoDurations(json: unknown): Parsed<Map<string, number>> {
  const page = videosPageSchema.safeParse(json);
  if (!page.success) return { ok: false, error: "response is not a videos page" };
  const durations = new Map<string, number>();
  for (const item of page.data.items) {
    const seconds = parseIsoDuration(item.contentDetails.duration);
    if (seconds !== undefined) durations.set(item.id, seconds);
  }
  return { ok: true, data: durations };
}

/**
 * Channel videos as items, with durations when known. With a limit, a video known to be
 * longer is dropped; one with no known duration stays.
 */
export function videosToItems(
  videos: FeedVideo[],
  durations: Map<string, number>,
  maxMinutes: number | undefined,
): RawItem[] {
  const items: RawItem[] = [];
  for (const video of videos) {
    if (video.isShort) continue;
    const seconds = durations.get(video.id);
    if (maxMinutes !== undefined && seconds !== undefined && seconds > maxMinutes * 60) continue;
    const item: RawItem = {
      title: video.title,
      url: `https://www.youtube.com/watch?v=${video.id}`,
      publishedUtc: video.publishedUtc,
      imageUrl: `https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`,
      categories: [],
    };
    if (seconds !== undefined) item.durationSeconds = seconds;
    items.push(item);
  }
  return items;
}
