import { describe, expect, it } from "vitest";
import type { FeedSource } from "../model.js";
import {
  itemLink,
  MAX_ITEMS_PER_COLUMN,
  MAX_ITEMS_PER_SOURCE,
  parseFeeds,
  pickColumn,
  STALE_NOTE_AFTER_HOURS,
  staleSourceNames,
} from "./feeds.js";

function source(
  id: string,
  column: FeedSource["column"],
  times: string[],
  stale = false,
): FeedSource {
  return {
    id,
    name: id.toUpperCase(),
    column,
    items: times.map((publishedUtc, i) => ({
      title: `${id} ${i}`,
      url: `https://example.com/${id}/${i}`,
      publishedUtc,
    })),
    lastSuccessUtc: "2026-12-08T10:00:00Z",
    stale,
  };
}

describe("pickColumn", () => {
  it("keeps only the column, newest first, tagged with the source name", () => {
    const sources = [
      source("a", "pt-news", ["2026-12-08T08:00:00Z", "2026-12-08T10:00:00Z"]),
      source("b", "pt-news", ["2026-12-08T09:00:00Z"]),
      source("c", "podcasts", ["2026-12-08T11:00:00Z"]),
    ];
    const items = pickColumn(sources, "pt-news");
    expect(items.map((i) => i.title)).toEqual(["a 1", "b 0", "a 0"]);
    expect(items[0]?.sourceName).toBe("A");
  });

  it("takes at most 3 from one source, its newest", () => {
    const times = ["01", "05", "04", "03", "02"].map((h) => `2026-12-08T${h}:00:00Z`);
    const items = pickColumn([source("a", "en-news", times)], "en-news");
    expect(items).toHaveLength(MAX_ITEMS_PER_SOURCE);
    expect(items.map((i) => i.title)).toEqual(["a 1", "a 2", "a 3"]);
  });

  it("takes at most 10 in all", () => {
    const sources = ["a", "b", "c", "d", "e"].map((id) =>
      source(id, "youtube", [
        "2026-12-08T05:00:00Z",
        "2026-12-08T04:00:00Z",
        "2026-12-08T03:00:00Z",
      ]),
    );
    expect(pickColumn(sources, "youtube")).toHaveLength(MAX_ITEMS_PER_COLUMN);
  });

  it("gives nothing for a column with no sources", () => {
    expect(pickColumn([], "podcasts")).toEqual([]);
  });
});

describe("staleSourceNames", () => {
  // source() stamps lastSuccessUtc 2026-12-08T10:00:00Z.
  const threshold = Date.parse("2026-12-08T10:00:00Z") + STALE_NOTE_AFTER_HOURS * 60 * 60 * 1000;
  const later = new Date("2026-12-10T10:00:00Z");

  it("names the stale sources of the column only", () => {
    const sources = [
      source("record", "pt-news", [], true),
      source("abola", "pt-news", []),
      source("bbc", "en-news", [], true),
    ];
    expect(staleSourceNames(sources, "pt-news", later)).toEqual(["RECORD"]);
    expect(staleSourceNames(sources, "podcasts", later)).toEqual([]);
  });

  it("says nothing until the last success is that old", () => {
    const sources = [source("record", "pt-news", [], true)];
    expect(staleSourceNames(sources, "pt-news", new Date(threshold - 1))).toEqual([]);
    expect(staleSourceNames(sources, "pt-news", new Date(threshold))).toEqual(["RECORD"]);
    expect(staleSourceNames(sources, "pt-news", new Date(threshold + 1))).toEqual(["RECORD"]);
  });

  it("never names a source that is not stale, however old", () => {
    const sources = [source("abola", "pt-news", [])];
    expect(staleSourceNames(sources, "pt-news", later)).toEqual([]);
  });
});

describe("parseFeeds", () => {
  it("accepts the right shape and rejects the wrong one", () => {
    expect(parseFeeds({ generatedUtc: "2026-12-08T10:00:00Z", sources: [] }).sources).toEqual([]);
    expect(() => parseFeeds({ sources: [] })).toThrow();
    expect(() => parseFeeds(null)).toThrow();
  });
});

describe("itemLink", () => {
  const plain = { title: "T", url: "https://example.com/a", publishedUtc: "x", sourceName: "S" };
  const show = { ...plain, spotifyShowId: "06QIGhqK31Qw1UvfHzRIDA" };

  it("links an item without a show to its own page, in a new tab", () => {
    expect(itemLink(plain, true)).toEqual({ href: plain.url, newTab: true });
    expect(itemLink(plain, false)).toEqual({ href: plain.url, newTab: true });
  });

  it("links a show to the https page on a phone, in a new tab", () => {
    expect(itemLink(show, true)).toEqual({
      href: "https://open.spotify.com/show/06QIGhqK31Qw1UvfHzRIDA",
      newTab: true,
    });
  });

  it("links a show to the spotify: scheme on desktop, with no new tab", () => {
    expect(itemLink(show, false)).toEqual({
      href: "spotify:show:06QIGhqK31Qw1UvfHzRIDA",
      newTab: false,
    });
  });

  it("pickColumn carries the show id to its items", () => {
    const podcast: FeedSource = { ...source("pod", "podcasts", ["2026-12-01T00:00:00Z"]) };
    podcast.spotifyShowId = "06QIGhqK31Qw1UvfHzRIDA";
    const [item] = pickColumn(
      [podcast, source("o", "podcasts", ["2026-11-01T00:00:00Z"])],
      "podcasts",
    );
    expect(item?.spotifyShowId).toBe("06QIGhqK31Qw1UvfHzRIDA");
    const [other] = pickColumn([source("o", "podcasts", ["2026-11-01T00:00:00Z"])], "podcasts");
    expect(other).not.toHaveProperty("spotifyShowId");
  });
});
