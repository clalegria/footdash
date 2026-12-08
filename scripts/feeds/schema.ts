/**
 * Validates public/data/feeds.json read back from disk (the previous run's output, or what
 * push-feeds uploads). Keep in step with FeedsSnapshot in src/model.ts.
 */
import { z } from "zod";
import type { FeedsSnapshot } from "../../src/model.js";

const feedItemSchema = z.object({
  title: z.string(),
  url: z.string(),
  publishedUtc: z.string(),
  imageUrl: z.string().optional(),
  durationSeconds: z.number().optional(),
});

const feedSourceSchema = z.object({
  id: z.string(),
  name: z.string(),
  column: z.enum(["pt-news", "en-news", "podcasts", "youtube"]),
  spotifyShowId: z.string().optional(),
  items: z.array(feedItemSchema),
  lastSuccessUtc: z.string(),
  stale: z.boolean(),
});

const feedsSnapshotSchema = z.object({
  generatedUtc: z.string(),
  sources: z.array(feedSourceSchema),
});

/** The file's text as a snapshot, or null if it is not JSON or not a feeds snapshot. */
export function parseFeedsSnapshot(text: string): FeedsSnapshot | null {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  const result = feedsSnapshotSchema.safeParse(json);
  if (!result.success) return null;
  // The schema mirrors FeedsSnapshot; TypeScript cannot see through "optional" under
  // exactOptionalPropertyTypes, hence the cast.
  return result.data as FeedsSnapshot;
}
