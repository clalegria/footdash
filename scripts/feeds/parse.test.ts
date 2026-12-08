import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cleanText, decodeBytes, parseItunesDuration, parseNewsFeed, toUtcIso } from "./parse.js";

const FIXTURE_DIR = join(import.meta.dirname, "..", "..", "tests", "fixtures", "feeds");

/** The fixture's bytes decoded the way the provider does (Record needs its ISO-8859-1). */
function load(name: string, contentType: string | null = null): string {
  return decodeBytes(new Uint8Array(readFileSync(join(FIXTURE_DIR, name))), contentType);
}

function items(name: string, contentType: string | null = null) {
  const parsed = parseNewsFeed(load(name, contentType));
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.data;
}

describe("decodeBytes", () => {
  it("reads ISO-8859-1 from the content-type", () => {
    const bytes = new Uint8Array([0x54, 0xed, 0x74, 0x75, 0x6c, 0x6f]);
    expect(decodeBytes(bytes, "text/xml; charset=ISO-8859-1")).toBe("Título");
  });

  it("reads the charset from the XML declaration when the header has none", () => {
    const head = '<?xml version="1.0" encoding="iso-8859-1"?>';
    const bytes = new Uint8Array([...new TextEncoder().encode(head), 0xe9]);
    expect(decodeBytes(bytes, "application/xml")).toBe(`${head}é`);
  });

  it("falls back to UTF-8 for no charset or an unknown one", () => {
    const bytes = new TextEncoder().encode("Título");
    expect(decodeBytes(bytes, null)).toBe("Título");
    expect(decodeBytes(bytes, "text/xml; charset=nonsense-9")).toBe("Título");
  });
});

describe("cleanText", () => {
  it("unwraps CDATA, decodes entities and collapses whitespace", () => {
    expect(cleanText("<![CDATA[  A &amp; B \n C ]]>")).toBe("A & B C");
    expect(cleanText("  Ol&#225; &amp; &#x41;do  ")).toBe("Olá & Ado");
  });

  it("unwraps Record's double-escaped CDATA", () => {
    expect(cleanText("&lt;![CDATA[ Título ]]&gt;")).toBe("Título");
  });

  it("decodes entities inside CDATA, as Football365 writes them", () => {
    expect(cleanText("<![CDATA[&#8216;We can do what we want&#8217; &#8211; chief]]>")).toBe(
      "‘We can do what we want’ – chief",
    );
  });
});

describe("toUtcIso", () => {
  it("reads RFC 822 dates with Z, GMT and numeric zones", () => {
    expect(toUtcIso("Tue, 08 Dec 2026 01:10:00 Z")).toBe("2026-12-08T01:10:00Z");
    expect(toUtcIso("Mon, 07 Dec 2026 23:37:34 GMT")).toBe("2026-12-07T23:37:34Z");
    expect(toUtcIso("Tue, 8 Dec 2026 00:23:00 +0000")).toBe("2026-12-08T00:23:00Z");
    expect(toUtcIso("Tue, 08 Dec 2026 01:00:00 +0100")).toBe("2026-12-08T00:00:00Z");
  });

  it("reads Atom ISO dates and rejects garbage", () => {
    expect(toUtcIso("2026-12-08T01:10:00+00:00")).toBe("2026-12-08T01:10:00Z");
    expect(toUtcIso("yesterday")).toBe("");
  });
});

describe("parseItunesDuration", () => {
  it("reads seconds, MM:SS and HH:MM:SS", () => {
    expect(parseItunesDuration("3723")).toBe(3723);
    expect(parseItunesDuration("45:44")).toBe(45 * 60 + 44);
    expect(parseItunesDuration("1:01:03")).toBe(3663);
  });

  it("returns undefined for empty or odd values", () => {
    expect(parseItunesDuration("")).toBeUndefined();
    expect(parseItunesDuration("1h 2m")).toBeUndefined();
    expect(parseItunesDuration("0")).toBeUndefined();
  });
});

describe("parseNewsFeed", () => {
  it("refuses a document that is not a feed", () => {
    expect(parseNewsFeed("<html><body>Forbidden</body></html>").ok).toBe(false);
  });

  it("reads Record: ISO-8859-1, double-escaped CDATA, date with Z, enclosure image", () => {
    const list = items("record-20261208.xml", "text/xml; charset=ISO-8859-1");
    expect(list.length).toBeGreaterThan(0);
    const first = list[0];
    expect(first?.title).toBe("Ultras de Sporting e Roma envolvidos em confrontos em Itália");
    expect(first?.publishedUtc).toBe("2026-12-08T01:10:00Z");
    expect(first?.url).toMatch(/^https:\/\/www\.record\.pt\//);
    expect(first?.imageUrl).toMatch(/^https:\/\/cdn\.record\.pt\/images\//);
    expect(first?.categories).toContain("Vídeos");
    for (const item of list) expect(item.title).not.toMatch(/CDATA|&lt;|�/);
  });

  it("reads A Bola: plain titles, no image", () => {
    const list = items("abola-20261208.xml");
    expect(list.length).toBeGreaterThan(0);
    expect(list.some((i) => i.title.includes("Gonçalves"))).toBe(true);
    for (const item of list) expect(item.imageUrl).toBeUndefined();
  });

  it("reads Zerozero: media:content image", () => {
    const list = items("zerozero-20261208.xml");
    expect(list.length).toBeGreaterThan(0);
    for (const item of list) expect(item.imageUrl).toMatch(/^https:\/\/www\.zerozero\.pt\/img\//);
  });

  it("reads Maisfutebol: CDATA titles and a date with a one-digit day", () => {
    const list = items("maisfutebol-20261208.xml");
    expect(list[0]?.title).toBe("MAISFUTEBOL NO WHATSAPP: tudo o que é essencial está aqui");
    expect(list[0]?.publishedUtc).toBe("2026-12-08T00:23:00Z");
  });

  it("reads BBC: decoded link and media:thumbnail", () => {
    const list = items("bbc-20261208.xml");
    expect(list.length).toBeGreaterThan(0);
    for (const item of list) {
      expect(item.url).toContain("&at_campaign=rss");
      expect(item.url).not.toContain("&amp;");
      expect(item.imageUrl).toMatch(/^https:\/\/ichef\.bbci\.co\.uk\//);
    }
  });

  it("reads the Guardian: the widest media:content and its categories", () => {
    const list = items("guardian-20261208.xml");
    expect(list.length).toBeGreaterThan(0);
    const first = list[0];
    expect(first?.imageUrl).toMatch(/^https:\/\/i\.guim\.co\.uk\//);
    expect(first?.imageUrl).not.toContain("&amp;");
    expect(first?.categories).toContain("Football");
  });

  it("reads an Acast podcast: itunes duration and itunes:image", () => {
    const list = items("acast-tifo-podcast-20261208.xml");
    expect(list.length).toBeGreaterThan(0);
    expect(list[0]?.durationSeconds).toBe(3663);
    for (const item of list) {
      expect(item.url).toMatch(/^https:\/\/shows\.acast\.com\//);
      expect(item.imageUrl).toMatch(/^https:\/\/assets\.pippa\.io\//);
      expect(item.publishedUtc).toMatch(/Z$/);
    }
  });

  it("reads Atom entries and drops an item without a title, link or valid date", () => {
    const atom = `<feed xmlns="http://www.w3.org/2005/Atom">
      <entry><title>Good</title><link rel="self" href="https://x.test/self"/>
        <link rel="alternate" href="https://x.test/a?b=1&amp;c=2"/>
        <published>2026-12-08T01:10:00+00:00</published></entry>
      <entry><title></title><link href="https://x.test/b"/><published>2026-12-08T01:10:00Z</published></entry>
      <entry><title>No date</title><link href="https://x.test/c"/></entry>
      <entry><title>No link</title><published>2026-12-08T01:10:00Z</published></entry>
    </feed>`;
    const parsed = parseNewsFeed(atom);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data).toEqual([
      {
        title: "Good",
        url: "https://x.test/a?b=1&c=2",
        publishedUtc: "2026-12-08T01:10:00Z",
        categories: [],
      },
    ]);
  });
});
