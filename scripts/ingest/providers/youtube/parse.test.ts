import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { channelFeedUrl, decodeXml, parseFeed, uulfFeedUrl } from "./parse.js";

const FIXTURE_DIR = join(
  import.meta.dirname,
  "..",
  "..",
  "..",
  "..",
  "tests",
  "fixtures",
  "youtube",
);
const FIXTURES = ["dazn", "laliga", "ligue1", "vsports", "sporttv", "bundesliga"];

function loadFeed(name: string): string {
  return readFileSync(join(FIXTURE_DIR, `uulf-${name}-20261123.xml`), "utf8");
}

/** A minimal entry in the shape YouTube serves. */
function entry(id: string, title: string, published: string, href = "watch?v="): string {
  return `<entry>
  <id>yt:video:${id}</id>
  <yt:videoId>${id}</yt:videoId>
  <title>${title}</title>
  <link rel="alternate" href="https://www.youtube.com/${href}${id}"/>
  <published>${published}</published>
</entry>`;
}

function feed(...entries: string[]): string {
  return `<?xml version="1.0"?>\n<feed xmlns="http://www.w3.org/2005/Atom">\n<title>Videos</title>\n${entries.join("\n")}\n</feed>`;
}

describe("feed urls", () => {
  it("swaps UC for UULF in the uploads playlist id", () => {
    expect(uulfFeedUrl("UC1pS02BkdhdCAlzKjcZTksQ")).toBe(
      "https://www.youtube.com/feeds/videos.xml?playlist_id=UULF1pS02BkdhdCAlzKjcZTksQ",
    );
  });

  it("only swaps the leading UC", () => {
    expect(uulfFeedUrl("UCabUCcd")).toContain("playlist_id=UULFabUCcd");
  });

  it("builds the plain channel feed url", () => {
    expect(channelFeedUrl("UCabc")).toBe(
      "https://www.youtube.com/feeds/videos.xml?channel_id=UCabc",
    );
  });
});

describe("decodeXml", () => {
  it("decodes the five named entities", () => {
    expect(decodeXml("A &amp; B &lt;C&gt; &quot;D&quot; &apos;E&apos;")).toBe(
      "A & B <C> \"D\" 'E'",
    );
  });

  it("decodes decimal and hex numeric entities", () => {
    expect(decodeXml("M&#39;gladbach M&#x27;gladbach")).toBe("M'gladbach M'gladbach");
  });

  it("leaves unknown or invalid entities as they are", () => {
    expect(decodeXml("&nbsp; &#0; &#x110000;")).toBe("&nbsp; &#0; &#x110000;");
  });

  it("does not decode twice", () => {
    expect(decodeXml("&amp;lt;")).toBe("&lt;");
  });
});

describe("parseFeed on the recorded feeds", () => {
  it.each(FIXTURES)("%s: one video per <entry>, all well formed", (name) => {
    const xml = loadFeed(name);
    const result = parseFeed(xml);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const entryCount = xml.match(/<entry>/g)?.length ?? 0;
    expect(entryCount).toBeGreaterThan(0);
    expect(result.data).toHaveLength(entryCount);
    for (const video of result.data) {
      expect(video.id).toMatch(/^[\w-]{11}$/);
      expect(video.title.length).toBeGreaterThan(0);
      expect(video.publishedUtc).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
      expect(video.isShort).toBe(false);
    }
  });

  it("converts the +00:00 offset to Z and keeps the title text", () => {
    const result = parseFeed(loadFeed("dazn"));
    if (!result.ok) throw new Error(result.error);
    const resumo = result.data.find(
      (v) => v.title === "Resumo | Getafe 0-3 Atl Madrid | LALIGA 26/27",
    );
    expect(resumo?.publishedUtc).toBe("2026-11-22T22:45:13Z");
  });

  it("does not take the feed's own <title> or <published> as a video", () => {
    const result = parseFeed(loadFeed("dazn"));
    if (!result.ok) throw new Error(result.error);
    expect(result.data.some((v) => v.title === "Videos")).toBe(false);
    expect(result.data.some((v) => v.publishedUtc.startsWith("2021"))).toBe(false);
  });
});

describe("parseFeed on constructed feeds", () => {
  it("decodes entities in titles", () => {
    const result = parseFeed(
      feed(
        entry(
          "abcdefghijk",
          "Ajax &amp; PSV &#39;Highlights&#39; &quot;MD&quot;",
          "2026-11-22T10:00:00+00:00",
        ),
      ),
    );
    if (!result.ok) throw new Error(result.error);
    expect(result.data[0]?.title).toBe("Ajax & PSV 'Highlights' \"MD\"");
  });

  it("flags a Shorts link", () => {
    const result = parseFeed(
      feed(entry("abcdefghijk", "Short", "2026-11-22T10:00:00+00:00", "shorts/")),
    );
    if (!result.ok) throw new Error(result.error);
    expect(result.data[0]?.isShort).toBe(true);
  });

  it("is not a failure for a feed with no entries", () => {
    expect(parseFeed(feed())).toEqual({ ok: true, data: [] });
  });

  it("fails on an HTML page", () => {
    const result = parseFeed("<!DOCTYPE html><html><body>404 Not Found</body></html>");
    expect(result.ok).toBe(false);
  });

  it("fails on an empty response", () => {
    expect(parseFeed("").ok).toBe(false);
  });

  it("drops a malformed entry and keeps the others", () => {
    const good = entry("abcdefghijk", "Good", "2026-11-22T10:00:00+00:00");
    const badId = entry("short", "Bad id", "2026-11-22T10:00:00+00:00");
    const badDate = entry("abcdefghijl", "Bad date", "not a date");
    const noTitle = entry("abcdefghijm", "", "2026-11-22T10:00:00+00:00");
    const result = parseFeed(feed(badId, good, badDate, noTitle));
    if (!result.ok) throw new Error(result.error);
    expect(result.data.map((v) => v.title)).toEqual(["Good"]);
  });
});
