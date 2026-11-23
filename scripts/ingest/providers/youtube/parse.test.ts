import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  channelFeedUrl,
  decodeXml,
  MAX_PAGES,
  parseFeed,
  parsePlaylistPage,
  playlistItemsUrl,
  shouldFetchNextPage,
  uulfFeedUrl,
  uulfPlaylistId,
} from "./parse.js";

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

describe("Data API urls", () => {
  it("derives the uploads playlist id", () => {
    expect(uulfPlaylistId("UC1pS02BkdhdCAlzKjcZTksQ")).toBe("UULF1pS02BkdhdCAlzKjcZTksQ");
  });

  it("builds the first page url with no key and no page token", () => {
    const url = playlistItemsUrl("UULFabc", null);
    expect(url).toBe(
      "https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&maxResults=50&playlistId=UULFabc",
    );
    expect(url).not.toContain("key=");
  });

  it("adds the page token, encoded", () => {
    expect(playlistItemsUrl("UULFabc", "EAAa+/=")).toContain("&pageToken=EAAa%2B%2F%3D");
  });
});

function loadPage(n: 1 | 2): unknown {
  return JSON.parse(
    readFileSync(join(FIXTURE_DIR, `playlistitems-dazn-20261123-page${n}.json`), "utf8"),
  );
}

/** The raw items of a fixture page. */
function rawItems(n: 1 | 2): Record<string, unknown>[] {
  const page = loadPage(n) as { items: Record<string, unknown>[] };
  return page.items;
}

describe("parsePlaylistPage on the recorded pages", () => {
  it.each([1, 2] as const)("page %i: one video per item, all well formed", (n) => {
    const result = parsePlaylistPage(loadPage(n));
    if (!result.ok) throw new Error(result.error);
    expect(result.data.videos).toHaveLength(rawItems(n).length);
    for (const video of result.data.videos) {
      expect(video.id).toMatch(/^[\w-]{11}$/);
      expect(video.title.length).toBeGreaterThan(0);
      expect(video.publishedUtc).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
      expect(video.isShort).toBe(false);
    }
  });

  it("returns the next page token from page 1", () => {
    const result = parsePlaylistPage(loadPage(1));
    if (!result.ok) throw new Error(result.error);
    expect(result.data.nextPageToken).toBe(
      (loadPage(1) as { nextPageToken: string }).nextPageToken,
    );
  });

  it("parses known videos with their titles", () => {
    const ids = ["GnP_Y0FdA-c", "ogAYPDvgqIo", "Jvqv6rmnUo8"];
    const all = [1, 2].flatMap((n) => {
      const result = parsePlaylistPage(loadPage(n as 1 | 2));
      return result.ok ? result.data.videos : [];
    });
    for (const id of ids) {
      const video = all.find((v) => v.id === id);
      expect(video?.title.length).toBeGreaterThan(0);
    }
  });

  it("uses the video's own date, not the playlist date", () => {
    const first = rawItems(1)[0] as {
      contentDetails: { videoPublishedAt: string };
    };
    const result = parsePlaylistPage(loadPage(1));
    if (!result.ok) throw new Error(result.error);
    expect(result.data.videos[0]?.publishedUtc).toBe(first.contentDetails.videoPublishedAt);
  });

  it("drops a private video (no videoPublishedAt) and keeps the others", () => {
    const items = rawItems(1);
    const priv = structuredClone(items[0]) as { contentDetails: Record<string, unknown> };
    delete priv.contentDetails.videoPublishedAt;
    const result = parsePlaylistPage({ items: [priv, ...items.slice(1)] });
    if (!result.ok) throw new Error(result.error);
    expect(result.data.videos).toHaveLength(items.length - 1);
    expect(result.data.nextPageToken).toBeNull();
  });

  it("fails on something that is not a page", () => {
    expect(parsePlaylistPage("nope").ok).toBe(false);
    expect(parsePlaylistPage(null).ok).toBe(false);
    expect(parsePlaylistPage({ error: { code: 403 } }).ok).toBe(false);
  });
});

describe("shouldFetchNextPage", () => {
  const page1 = (() => {
    const result = parsePlaylistPage(loadPage(1));
    if (!result.ok) throw new Error(result.error);
    return result.data;
  })();
  const times = page1.videos.map((v) => v.publishedUtc).sort();
  const oldest = times[0] ?? "";

  it("continues while the page still reaches the cutoff", () => {
    expect(shouldFetchNextPage(page1, oldest, 1)).toBe(true);
    expect(shouldFetchNextPage(page1, "1999-01-01T00:00:00Z", 1)).toBe(true);
  });

  it("stops when the page's oldest video is older than the cutoff", () => {
    const newer = new Date(Date.parse(oldest) + 60_000).toISOString();
    expect(shouldFetchNextPage(page1, newer, 1)).toBe(false);
  });

  it("stops with no next page token", () => {
    expect(shouldFetchNextPage({ ...page1, nextPageToken: null }, "1999-01-01T00:00:00Z", 1)).toBe(
      false,
    );
  });

  it("stops after MAX_PAGES", () => {
    expect(shouldFetchNextPage(page1, "1999-01-01T00:00:00Z", MAX_PAGES)).toBe(false);
    expect(shouldFetchNextPage(page1, "1999-01-01T00:00:00Z", MAX_PAGES - 1)).toBe(true);
  });
});
