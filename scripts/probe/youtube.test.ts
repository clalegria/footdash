import { describe, expect, it } from "vitest";
import { isHighlightTitle } from "../ingest/highlights.js";
import { channelIdFromPage } from "./youtube.js";

describe("isHighlightTitle", () => {
  it.each([
    "Resumo | Aston Villa 0-0 Sunderland | Premier League 26/27",
    "RAYO VALLECANO 0 - 1 VALENCIA CF | RESUMEN LALIGA EA SPORTS",
    "Résumé | OGC Nice 2-3 PSG",
    "Noslin Brilla All’Olimpico | LAZIO-LECCE | HIGHLIGHTS | SERIE A ENILIVE 2026/27",
  ])("accepts %s", (title) => {
    expect(isHighlightTitle(title)).toBe(true);
  });

  it.each([
    "RAYO VALLECANO vs VALENCIA CF | RUEDA DE PRENSA",
    "Noah Atubolu saves ANOTHER penalty! ❌😎",
  ])("rejects %s", (title) => {
    expect(isHighlightTitle(title)).toBe(false);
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
