import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseFeed } from "../ingest/providers/youtube/parse.js";
import { parseIsoDuration, parseVideoDurations, videosToItems, videosUrl } from "./youtube.js";

const FIXTURE = join(
  import.meta.dirname,
  "..",
  "..",
  "tests",
  "fixtures",
  "youtube",
  "uulf-sporttv-20261123.xml",
);

function videos() {
  const parsed = parseFeed(readFileSync(FIXTURE, "utf8"));
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.data;
}

describe("parseIsoDuration", () => {
  it("reads hours, minutes and seconds", () => {
    expect(parseIsoDuration("PT1H2M3S")).toBe(3723);
    expect(parseIsoDuration("PT20M")).toBe(1200);
    expect(parseIsoDuration("PT45S")).toBe(45);
    expect(parseIsoDuration("P1DT1H")).toBe(90_000);
  });

  it("returns undefined for a live or premiere (zero) and for junk", () => {
    expect(parseIsoDuration("P0D")).toBeUndefined();
    expect(parseIsoDuration("PT0S")).toBeUndefined();
    expect(parseIsoDuration("20 minutes")).toBeUndefined();
  });
});

describe("parseVideoDurations", () => {
  it("maps ids to seconds and skips a video without a usable duration", () => {
    const parsed = parseVideoDurations({
      items: [
        { id: "aaaaaaaaaaa", contentDetails: { duration: "PT19M59S" } },
        { id: "bbbbbbbbbbb", contentDetails: { duration: "P0D" } },
      ],
    });
    expect(parsed).toEqual({ ok: true, data: new Map([["aaaaaaaaaaa", 1199]]) });
  });

  it("fails on a response that is not a videos page", () => {
    expect(parseVideoDurations({ error: { code: 403 } }).ok).toBe(false);
  });
});

describe("videosUrl", () => {
  it("lists the ids and never carries a key", () => {
    const url = videosUrl(["aaaaaaaaaaa", "bbbbbbbbbbb"]);
    expect(url).toContain("part=contentDetails&id=aaaaaaaaaaa,bbbbbbbbbbb");
    expect(url).not.toContain("key=");
  });
});

describe("videosToItems", () => {
  it("builds watch urls and thumbnails, newest order untouched", () => {
    const list = videos();
    const items = videosToItems(list, new Map(), undefined);
    expect(items.length).toBe(list.filter((v) => !v.isShort).length);
    const first = items[0];
    const id = list[0]?.id ?? "";
    expect(first?.url).toBe(`https://www.youtube.com/watch?v=${id}`);
    expect(first?.imageUrl).toBe(`https://i.ytimg.com/vi/${id}/mqdefault.jpg`);
    expect(first?.durationSeconds).toBeUndefined();
  });

  it("adds durations and drops videos longer than max_minutes", () => {
    const list = videos();
    const [short, long, unknown] = list;
    if (short === undefined || long === undefined || unknown === undefined)
      throw new Error("fixture");
    const durations = new Map([
      [short.id, 20 * 60],
      [long.id, 20 * 60 + 1],
    ]);
    const items = videosToItems([short, long, unknown], durations, 20);
    const urls = items.map((i) => i.url);
    expect(urls).toContain(`https://www.youtube.com/watch?v=${short.id}`);
    expect(urls).not.toContain(`https://www.youtube.com/watch?v=${long.id}`);
    // No known duration: kept, since we cannot tell.
    expect(urls).toContain(`https://www.youtube.com/watch?v=${unknown.id}`);
    expect(items[0]?.durationSeconds).toBe(20 * 60);
  });
});
