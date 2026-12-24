import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { FeedSource, FeedsSnapshot } from "../../src/model.js";
import { type FeedSourceConfig, loadFeeds } from "../lib/config.js";
import {
  applyFilters,
  buildSnapshot,
  MAX_ITEMS_PER_SOURCE,
  mergeSource,
  type SourceOutcome,
  selectItems,
} from "./merge.js";
import { decodeBytes, parseNewsFeed, type RawItem } from "./parse.js";
import { parseFeedsSnapshot } from "./schema.js";

const FIXTURE_DIR = join(import.meta.dirname, "..", "..", "tests", "fixtures", "feeds");
const NOW = "2026-12-08T10:00:00Z";

function fixtureItems(name: string): RawItem[] {
  const text = decodeBytes(new Uint8Array(readFileSync(join(FIXTURE_DIR, name))), null);
  const parsed = parseNewsFeed(text);
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.data;
}

/** The real config entry, so a filter in feeds.yaml is what is tested. */
function configOf(id: string): FeedSourceConfig {
  const source = loadFeeds().sources.find((s) => s.id === id);
  if (source === undefined) throw new Error(`no source ${id} in config/feeds.yaml`);
  return source;
}

function rawItem(n: number, extra: Partial<RawItem> = {}): RawItem {
  const day = String(n).padStart(2, "0");
  return {
    title: `Item ${n}`,
    url: `https://x.test/${n}`,
    publishedUtc: `2026-11-${day}T12:00:00Z`,
    categories: [],
    ...extra,
  };
}

const bbc = configOf("bbc");
const record = configOf("record");

describe("filters", () => {
  it("drops A Bola's Barba e Cabelo by title, any case", () => {
    const abola = configOf("abola");
    const items = fixtureItems("abola-20261208.xml");
    expect(items.some((i) => i.title.startsWith("Barba e Cabelo"))).toBe(true);
    const kept = applyFilters(items, abola);
    expect(kept.length).toBe(items.length - 1);
    expect(kept.some((i) => /barba e cabelo/i.test(i.title))).toBe(false);
  });

  it("drops Record's NBA items by category", () => {
    const items = fixtureItems("record-20261208.xml");
    const nba = items.filter((i) => i.categories.includes("NBA"));
    expect(nba.length).toBeGreaterThan(0);
    const kept = applyFilters(items, record);
    expect(kept.length).toBe(items.length - nba.length);
  });

  it("drops Maisfutebol's pinned promos and other sports by url and keeps real articles", () => {
    const items = fixtureItems("maisfutebol-20261208.xml");
    const kept = applyFilters(items, configOf("maisfutebol"));
    expect(items.length - kept.length).toBe(3);
    for (const item of kept) {
      expect(item.url).not.toContain("/maisfutebol/whatsapp/");
      expect(item.url).not.toContain("/google/google-search/");
      expect(item.url).not.toContain("/motociclismo/");
      expect(item.url).not.toContain("/modalidades/");
    }
  });

  it("matches case-insensitively and ignores empty words", () => {
    const source: FeedSourceConfig = { ...bbc, exclude_title: ["ABC", ""] };
    const kept = applyFilters([rawItem(1, { title: "xx abc xx" }), rawItem(2)], source);
    expect(kept.map((i) => i.title)).toEqual(["Item 2"]);
  });
});

describe("not_football", () => {
  const words = ["NBA", "Fórmula 1"];

  it("drops a news item whose title has a word, ignoring case", () => {
    const items = [rawItem(1, { title: "Knicks vencem na nba" }), rawItem(2)];
    const kept = applyFilters(items, bbc, words);
    expect(kept.map((i) => i.title)).toEqual(["Item 2"]);
    const accented = [rawItem(3, { title: "Hoje: FÓRMULA 1 em Abu Dhabi" })];
    expect(applyFilters(accented, configOf("record"), words)).toEqual([]);
  });

  it("does not touch podcast or YouTube sources", () => {
    const items = [rawItem(1, { title: "The NBA and football" })];
    expect(applyFilters(items, configOf("tifo-podcast"), words).length).toBe(1);
    expect(applyFilters(items, configOf("tifo"), words).length).toBe(1);
  });

  it("is read from config and defaults to none", () => {
    expect(loadFeeds().not_football).toContain("NBA");
    expect(applyFilters([rawItem(1, { title: "NBA" })], bbc).length).toBe(1);
  });
});

describe("selectItems", () => {
  it("sorts newest first, caps at the maximum and leaves out the filter-only fields", () => {
    const raw = Array.from({ length: MAX_ITEMS_PER_SOURCE + 5 }, (_, i) => rawItem(i + 1));
    const picked = selectItems(raw, bbc);
    expect(picked.length).toBe(MAX_ITEMS_PER_SOURCE);
    expect(picked[0]?.title).toBe(`Item ${raw.length}`);
    expect(picked.map((i) => i.publishedUtc)).toEqual(
      [...picked.map((i) => i.publishedUtc)].sort().reverse(),
    );
    expect(Object.keys(picked[0] ?? {})).toEqual(["title", "url", "publishedUtc"]);
  });

  it("keeps image and duration when present", () => {
    const [item] = selectItems(
      [rawItem(3, { imageUrl: "https://x.test/i.jpg", durationSeconds: 60 })],
      bbc,
    );
    expect(item).toMatchObject({ imageUrl: "https://x.test/i.jpg", durationSeconds: 60 });
  });
});

function previousSource(id: string): FeedSource {
  return {
    id,
    name: id,
    column: "en-news",
    items: [{ title: "Old", url: "https://x.test/old", publishedUtc: "2026-12-01T00:00:00Z" }],
    lastSuccessUtc: "2026-12-07T10:00:00Z",
    stale: false,
  };
}

describe("mergeSource", () => {
  it("a success replaces the items and stamps lastSuccessUtc", () => {
    const { entry } = mergeSource(
      bbc,
      { ok: true, items: [rawItem(5)] },
      previousSource("bbc"),
      NOW,
    );
    expect(entry).toMatchObject({
      id: "bbc",
      name: bbc.name,
      column: "en-news",
      stale: false,
      lastSuccessUtc: NOW,
    });
    expect(entry?.items.map((i) => i.title)).toEqual(["Item 5"]);
  });

  it("adds a note to the log line, not to the entry", () => {
    const outcome: SourceOutcome = { ok: true, items: [rawItem(5)], note: "via RSS (API: x)" };
    const { entry, line } = mergeSource(bbc, outcome, undefined, NOW);
    expect(line).toBe(`${bbc.name}: 1 items, via RSS (API: x)`);
    expect(entry).not.toHaveProperty("note");
    expect(JSON.stringify(entry)).not.toContain("via RSS");
  });

  it("a failure keeps the previous items, stale, with the old lastSuccessUtc", () => {
    const before = previousSource("bbc");
    const { entry, line } = mergeSource(bbc, { ok: false, error: "HTTP 500" }, before, NOW);
    expect(entry).toEqual({ ...before, name: bbc.name, stale: true });
    expect(line).toContain("HTTP 500");
  });

  it("a failure with no previous entry leaves the source out", () => {
    const { entry, line } = mergeSource(bbc, { ok: false, error: "HTTP 500" }, undefined, NOW);
    expect(entry).toBeNull();
    expect(line).toContain("left out");
  });
});

describe("spotifyShowId", () => {
  const tifoPodcast = configOf("tifo-podcast");
  const showId = tifoPodcast.spotify_show;

  it("is copied from config on a success", () => {
    expect(showId).toBeDefined();
    const { entry } = mergeSource(tifoPodcast, { ok: true, items: [rawItem(1)] }, undefined, NOW);
    expect(entry?.spotifyShowId).toBe(showId);
  });

  it("is copied from config on a stale carried-over source, not from the previous file", () => {
    const before: FeedSource = {
      ...previousSource("tifo-podcast"),
      column: "podcasts",
      spotifyShowId: "OLDOLDOLDOLDOLDOLDOLDO",
    };
    const { entry } = mergeSource(tifoPodcast, { ok: false, error: "x" }, before, NOW);
    expect(entry?.stale).toBe(true);
    expect(entry?.spotifyShowId).toBe(showId);
  });

  it("is left out for a source without one, and survives the file schema", () => {
    const { entry } = mergeSource(bbc, { ok: true, items: [rawItem(1)] }, undefined, NOW);
    expect(entry).not.toHaveProperty("spotifyShowId");
    const outcomes = new Map<string, SourceOutcome>([
      ["tifo-podcast", { ok: true, items: [rawItem(1)] }],
    ]);
    const { snapshot } = buildSnapshot([tifoPodcast], outcomes, null, NOW);
    expect(parseFeedsSnapshot(JSON.stringify(snapshot))).toEqual(snapshot);
  });
});

describe("buildSnapshot", () => {
  const guardian = configOf("guardian");

  it("follows config order, carries failures, and drops sources no longer in config", () => {
    const previous: FeedsSnapshot = {
      generatedUtc: "2026-12-07T10:00:00Z",
      sources: [previousSource("removed"), previousSource("guardian"), previousSource("bbc")],
    };
    const outcomes = new Map<string, SourceOutcome>([
      ["bbc", { ok: true, items: [rawItem(2)] }],
      ["guardian", { ok: false, error: "HTTP 403" }],
    ]);
    const { snapshot, lines } = buildSnapshot([bbc, guardian], outcomes, previous, NOW);
    expect(snapshot.generatedUtc).toBe(NOW);
    expect(snapshot.sources.map((s) => s.id)).toEqual(["bbc", "guardian"]);
    expect(snapshot.sources.map((s) => s.stale)).toEqual([false, true]);
    expect(lines.length).toBe(2);
  });

  it("leaves out a failed source when there is no previous file", () => {
    const outcomes = new Map<string, SourceOutcome>([
      ["bbc", { ok: false, error: "timeout" }],
      ["guardian", { ok: true, items: [rawItem(2)] }],
    ]);
    const { snapshot } = buildSnapshot([bbc, guardian], outcomes, null, NOW);
    expect(snapshot.sources.map((s) => s.id)).toEqual(["guardian"]);
  });

  it("the output round-trips through the file schema", () => {
    const outcomes = new Map<string, SourceOutcome>([["bbc", { ok: true, items: [rawItem(2)] }]]);
    const { snapshot } = buildSnapshot([bbc], outcomes, null, NOW);
    expect(parseFeedsSnapshot(JSON.stringify(snapshot))).toEqual(snapshot);
    expect(parseFeedsSnapshot("not json")).toBeNull();
    expect(parseFeedsSnapshot('{"sources":[]}')).toBeNull();
  });
});

describe("selectItems duplicates", () => {
  it("keeps one copy of a title listed twice, the newest", () => {
    const items = [
      rawItem(3, { title: "Same story", url: "https://x.test/a" }),
      rawItem(5, { title: "Same story", url: "https://x.test/b" }),
      rawItem(4),
    ];
    const picked = selectItems(items, bbc);
    expect(picked.map((i) => i.url)).toEqual(["https://x.test/b", "https://x.test/4"]);
  });
});
