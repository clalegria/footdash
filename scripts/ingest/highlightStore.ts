/**
 * The highlight video store, data/highlights.json (committed; the UI never reads it): the
 * videos seen on the configured YouTube channels over the last `keep_days`, so a highlight
 * that has scrolled out of a feed can still be matched to its match. Pure: the schema for
 * reading the file and the merge of a fresh fetch into it. `now` is passed in.
 */
import { z } from "zod";
import type { ChannelFetch } from "./providers/youtube/parse.js";

const storedChannelSchema = z.object({
  name: z.string(),
  /** The last run that read this channel's feed. */
  lastSuccessUtc: z.string(),
  /** true = the latest fetch failed; the videos below are from before. */
  stale: z.boolean(),
});

const storedVideoSchema = z.object({
  id: z.string(),
  title: z.string(),
  publishedUtc: z.string(),
  /** The channel's name, as in config/highlight-channels.yaml. */
  channel: z.string(),
});

const highlightStoreSchema = z.object({
  channels: z.array(storedChannelSchema),
  videos: z.array(storedVideoSchema),
});

export type StoredChannel = z.infer<typeof storedChannelSchema>;
export type StoredVideo = z.infer<typeof storedVideoSchema>;
export type HighlightStore = z.infer<typeof highlightStoreSchema>;

/** The store from a file's text; null when it is not valid JSON or not the right shape. */
export function parseHighlightStore(text: string): HighlightStore | null {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  const result = highlightStoreSchema.safeParse(json);
  return result.success ? result.data : null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Folds a fetch into the store. A channel that was read adds its non-Short videos (same id:
 * the new data wins) and gets lastSuccessUtc = now; one that failed keeps its videos and
 * old lastSuccessUtc and is marked stale; a skipped one, or one not in `fetches`, is left
 * as it was. Videos published before now - keepDays are dropped. Output is sorted, so
 * reruns give small diffs.
 */
export function mergeHighlights(
  previous: HighlightStore | null,
  fetches: ChannelFetch[],
  keepDays: number,
  now: Date,
): HighlightStore {
  const nowUtc = now.toISOString().replace(".000Z", "Z");

  const channels = new Map<string, StoredChannel>();
  for (const channel of previous?.channels ?? []) channels.set(channel.name, channel);

  const videos = new Map<string, StoredVideo>();
  for (const video of previous?.videos ?? []) videos.set(video.id, video);

  for (const fetched of fetches) {
    if (fetched.status === "ok") {
      channels.set(fetched.channel, {
        name: fetched.channel,
        lastSuccessUtc: nowUtc,
        stale: false,
      });
      for (const video of fetched.videos) {
        if (video.isShort) continue;
        videos.set(video.id, {
          id: video.id,
          title: video.title,
          publishedUtc: video.publishedUtc,
          channel: fetched.channel,
        });
      }
    } else if (fetched.status === "failed") {
      // A channel that never succeeded has no lastSuccessUtc to keep, so it gets no entry.
      const old = channels.get(fetched.channel);
      if (old !== undefined) channels.set(fetched.channel, { ...old, stale: true });
    }
  }

  const oldest = now.getTime() - keepDays * DAY_MS;
  const keptVideos = [...videos.values()]
    .filter((video) => Date.parse(video.publishedUtc) >= oldest)
    .sort((a, b) => {
      if (a.publishedUtc !== b.publishedUtc) return a.publishedUtc < b.publishedUtc ? 1 : -1;
      return a.id < b.id ? -1 : 1;
    });
  const sortedChannels = [...channels.values()].sort((a, b) => a.name.localeCompare(b.name));

  return { channels: sortedChannels, videos: keptVideos };
}
