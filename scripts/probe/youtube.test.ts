import { describe, expect, it } from "vitest";
import { channelIdFromPage, looksLikeHighlight, parseFeed } from "./youtube.js";

describe("looksLikeHighlight", () => {
  it.each([
    "Resumo | Aston Villa 0-0 Sunderland | Premier League 26/27",
    "RAYO VALLECANO 0 - 1 VALENCIA CF | RESUMEN LALIGA EA SPORTS",
    "Noslin Brilla All’Olimpico | LAZIO-LECCE | HIGHLIGHTS | SERIE A ENILIVE 2026/27",
  ])("accepts %s", (title) => {
    expect(looksLikeHighlight(title)).toBe(true);
  });

  it.each([
    "RAYO VALLECANO vs VALENCIA CF | RUEDA DE PRENSA",
    "Noah Atubolu saves ANOTHER penalty! ❌😎",
  ])("rejects %s", (title) => {
    expect(looksLikeHighlight(title)).toBe(false);
  });
});

describe("parseFeed", () => {
  const xml = `<feed>
    <entry><title>Resumo | Benfica 2-1 Porto &amp; mais</title>
      <link rel="alternate" href="https://www.youtube.com/watch?v=abc"/>
      <published>2026-11-21T22:00:00+00:00</published></entry>
    <entry><title>Golo!</title>
      <link rel="alternate" href="https://www.youtube.com/shorts/xyz"/>
      <published>2026-11-20T10:00:00+00:00</published></entry>
  </feed>`;

  it("reads each entry's title, date and Shorts flag", () => {
    expect(parseFeed(xml)).toEqual([
      {
        title: "Resumo | Benfica 2-1 Porto & mais",
        published: "2026-11-21T22:00:00+00:00",
        isShort: false,
      },
      { title: "Golo!", published: "2026-11-20T10:00:00+00:00", isShort: true },
    ]);
  });
});

describe("channelIdFromPage", () => {
  it("finds the id in the canonical link", () => {
    const html = '<link rel="canonical" href="https://www.youtube.com/channel/UCabc_-123">';
    expect(channelIdFromPage(html)).toBe("UCabc_-123");
  });

  it("returns null when absent", () => {
    expect(channelIdFromPage("<html></html>")).toBeNull();
  });
});
