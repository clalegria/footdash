import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadHighlightChannels } from "../lib/config.js";
import {
  type HighlightStore,
  mergeHighlights,
  parseHighlightStore,
  type StoredVideo,
} from "./highlightStore.js";
import { type ChannelFetch, type FeedVideo, parseFeed } from "./providers/youtube/parse.js";

const config = loadHighlightChannels();
const keepDays = config.keep_days;
const DAY_MS = 24 * 60 * 60 * 1000;
const now = new Date("2026-11-23T12:00:00Z");
const nowUtc = "2026-11-23T12:00:00Z";
const [firstChannel, secondChannel] = config.channels;
if (firstChannel === undefined || secondChannel === undefined) {
  throw new Error("config needs two channels");
}
const channelA = firstChannel.name;
const channelB = secondChannel.name;

function video(id: string, title: string, publishedUtc: string, isShort = false): FeedVideo {
  return { id, title, publishedUtc, isShort };
}

function stored(id: string, publishedUtc: string, channel = channelA): StoredVideo {
  return { id, title: `title ${id}`, publishedUtc, channel };
}

function ok(channel: string, videos: FeedVideo[]): ChannelFetch {
  return { status: "ok", channel, videos };
}

const FIXTURE = join(import.meta.dirname, "..", "..", "tests", "fixtures", "youtube");

describe("parseHighlightStore", () => {
  it("reads a valid store", () => {
    const store: HighlightStore = {
      channels: [{ name: "X", lastSuccessUtc: nowUtc, stale: false }],
      videos: [stored("aaaaaaaaaaa", nowUtc)],
    };
    expect(parseHighlightStore(JSON.stringify(store))).toEqual(store);
  });

  it("is null for text that is not JSON", () => {
    expect(parseHighlightStore("{nope")).toBeNull();
    expect(parseHighlightStore("")).toBeNull();
  });

  it("is null for JSON of the wrong shape", () => {
    expect(parseHighlightStore("[]")).toBeNull();
    expect(parseHighlightStore(JSON.stringify({ channels: [], videos: [{ id: 1 }] }))).toBeNull();
    expect(parseHighlightStore(JSON.stringify({ channels: [] }))).toBeNull();
  });
});

describe("mergeHighlights", () => {
  it("adds the videos of an ok channel from a recorded feed, and stamps the channel", () => {
    const xml = readFileSync(join(FIXTURE, "uulf-dazn-20261123.xml"), "utf8");
    const parsed = parseFeed(xml);
    if (!parsed.ok) throw new Error(parsed.error);
    const result = mergeHighlights(null, [ok(channelA, parsed.data)], keepDays, now);
    expect(result.videos).toHaveLength(parsed.data.length);
    expect(result.videos.every((v) => v.channel === channelA)).toBe(true);
    expect(result.channels).toEqual([{ name: channelA, lastSuccessUtc: nowUtc, stale: false }]);
  });

  it("dedupes by id and the new data wins", () => {
    const previous: HighlightStore = {
      channels: [],
      videos: [{ ...stored("aaaaaaaaaaa", "2026-11-22T10:00:00Z"), title: "old title" }],
    };
    const result = mergeHighlights(
      previous,
      [ok(channelB, [video("aaaaaaaaaaa", "new title", "2026-11-22T10:00:00Z")])],
      keepDays,
      now,
    );
    expect(result.videos).toEqual([
      {
        id: "aaaaaaaaaaa",
        title: "new title",
        publishedUtc: "2026-11-22T10:00:00Z",
        channel: channelB,
      },
    ]);
  });

  it("skips Shorts", () => {
    const result = mergeHighlights(
      null,
      [
        ok(channelA, [
          video("aaaaaaaaaaa", "Short", "2026-11-22T10:00:00Z", true),
          video("bbbbbbbbbbb", "Long", "2026-11-22T10:00:00Z"),
        ]),
      ],
      keepDays,
      now,
    );
    expect(result.videos.map((v) => v.id)).toEqual(["bbbbbbbbbbb"]);
  });

  it("prunes videos older than keep_days from the config, keeping the edge", () => {
    const edge = new Date(now.getTime() - keepDays * DAY_MS).toISOString();
    const justOlder = new Date(now.getTime() - keepDays * DAY_MS - 1000).toISOString();
    const result = mergeHighlights(
      { channels: [], videos: [stored("ooooooooooo", justOlder)] },
      [ok(channelA, [video("eeeeeeeeeee", "edge", edge), video("nnnnnnnnnnn", "new", nowUtc)])],
      keepDays,
      now,
    );
    expect(result.videos.map((v) => v.id).sort()).toEqual(["eeeeeeeeeee", "nnnnnnnnnnn"]);
  });

  it("prunes a fresh video that is already too old", () => {
    const tooOld = new Date(now.getTime() - keepDays * DAY_MS - 1000).toISOString();
    const result = mergeHighlights(
      null,
      [ok(channelA, [video("aaaaaaaaaaa", "x", tooOld)])],
      keepDays,
      now,
    );
    expect(result.videos).toEqual([]);
  });

  it("keeps a failed channel's videos and old lastSuccessUtc, marking it stale", () => {
    const previous: HighlightStore = {
      channels: [{ name: channelA, lastSuccessUtc: "2026-11-21T08:00:00Z", stale: false }],
      videos: [stored("aaaaaaaaaaa", "2026-11-21T07:00:00Z")],
    };
    const result = mergeHighlights(
      previous,
      [{ status: "failed", channel: channelA, reason: "HTTP 500" }],
      keepDays,
      now,
    );
    expect(result.channels).toEqual([
      { name: channelA, lastSuccessUtc: "2026-11-21T08:00:00Z", stale: true },
    ]);
    expect(result.videos).toEqual(previous.videos);
  });

  it("gives a failed channel that never succeeded no entry", () => {
    const result = mergeHighlights(
      null,
      [{ status: "failed", channel: channelA, reason: "HTTP 500" }],
      keepDays,
      now,
    );
    expect(result).toEqual({ channels: [], videos: [] });
  });

  it("a later ok fetch clears stale", () => {
    const previous: HighlightStore = {
      channels: [{ name: channelA, lastSuccessUtc: "2026-11-21T08:00:00Z", stale: true }],
      videos: [],
    };
    const result = mergeHighlights(previous, [ok(channelA, [])], keepDays, now);
    expect(result.channels).toEqual([{ name: channelA, lastSuccessUtc: nowUtc, stale: false }]);
  });

  it("leaves a skipped channel and one not in the fetches as they were", () => {
    const previous: HighlightStore = {
      channels: [
        { name: channelA, lastSuccessUtc: "2026-11-21T08:00:00Z", stale: false },
        { name: channelB, lastSuccessUtc: "2026-11-20T08:00:00Z", stale: true },
      ],
      videos: [stored("aaaaaaaaaaa", "2026-11-21T07:00:00Z")],
    };
    const result = mergeHighlights(
      previous,
      [{ status: "skipped", channel: channelA, reason: "no channel_id" }],
      keepDays,
      now,
    );
    expect(result).toEqual({
      channels: [...previous.channels].sort((a, b) => a.name.localeCompare(b.name)),
      videos: previous.videos,
    });
  });

  it("sorts videos newest first (id breaks ties) and channels by name", () => {
    const result = mergeHighlights(
      null,
      [
        ok("Zed", [
          video("bbbbbbbbbbb", "b", "2026-11-22T10:00:00Z"),
          video("aaaaaaaaaaa", "a", "2026-11-22T10:00:00Z"),
        ]),
        ok("Alpha", [video("ccccccccccc", "c", "2026-11-23T10:00:00Z")]),
      ],
      keepDays,
      now,
    );
    expect(result.videos.map((v) => v.id)).toEqual(["ccccccccccc", "aaaaaaaaaaa", "bbbbbbbbbbb"]);
    expect(result.channels.map((c) => c.name)).toEqual(["Alpha", "Zed"]);
  });

  it("is idempotent for the same fetch", () => {
    const fetches = [ok(channelA, [video("aaaaaaaaaaa", "a", "2026-11-22T10:00:00Z")])];
    const once = mergeHighlights(null, fetches, keepDays, now);
    expect(mergeHighlights(once, fetches, keepDays, now)).toEqual(once);
  });
});
