import { describe, expect, it } from "vitest";
import { loadCompetitions, loadHighlightChannels } from "./config.js";

// These read the real files in config/, so a bad edit there fails `pnpm test`
// (and CI) before it can break an ingest run.
describe("config files", () => {
  it("competitions.yaml is valid and ids are unique", () => {
    const { competitions } = loadCompetitions();
    const ids = competitions.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("highlight-channels.yaml is valid and names only known competitions", () => {
    const known = new Set(loadCompetitions().competitions.map((c) => c.id));
    for (const channel of loadHighlightChannels().channels) {
      for (const competitionId of channel.competitions) {
        expect(known, `${channel.name} → ${competitionId}`).toContain(competitionId);
      }
    }
  });
});
