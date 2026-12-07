import { describe, expect, it } from "vitest";
import type { Match } from "../../src/model.js";
import { applyTv, type TvConfig } from "./tv.js";

function newMatch(extra: Partial<Match> = {}): Match {
  return {
    id: "espn-1",
    competitionId: "liga-portugal",
    kickoffUtc: "2026-11-28T20:30:00Z",
    status: "SCHEDULED",
    home: { id: "sl-benfica", name: "Benfica" },
    away: { id: "fc-porto", name: "Porto" },
    importance: 0,
    source: "espn",
    ...extra,
  };
}

function newConfig(): TvConfig {
  return {
    pt: {
      season: "test",
      competitions: {
        "liga-portugal": {
          channels: ["Sport TV"],
          exceptions: [{ team: "sl-benfica", home: true, channels: ["BTV"] }],
        },
        "empty-league": { channels: [], exceptions: [] },
      },
      national_teams: {},
    },
    abroad: {
      season: "test",
      countries: {
        gb: { "liga-portugal": { channels: ["Premier Sports"], exceptions: [] } },
        es: { "liga-portugal": { channels: ["DAZN"], exceptions: [] } },
        us: { "liga-portugal": { channels: ["Fallback US"], exceptions: [] } },
      },
    },
    overrides: { overrides: {} },
  };
}

describe("applyTv, Portugal", () => {
  it("an override wins and is confirmed", () => {
    const tv = newConfig();
    tv.overrides.overrides["espn-1"] = ["Sport TV 1"];
    expect(applyTv(newMatch(), tv).tvPt).toEqual({
      channels: ["Sport TV 1"],
      confidence: "confirmed",
    });
  });

  it("an exception with home: true applies when the team is at home", () => {
    expect(applyTv(newMatch(), newConfig()).tvPt).toEqual({
      channels: ["BTV"],
      confidence: "likely",
    });
  });

  it("an exception with home: true does not apply when the team is away", () => {
    const match = newMatch({
      home: { id: "fc-porto", name: "Porto" },
      away: { id: "sl-benfica", name: "Benfica" },
    });
    expect(applyTv(match, newConfig()).tvPt?.channels).toEqual(["Sport TV"]);
  });

  it("an exception with away: true applies when the team is away", () => {
    const tv = newConfig();
    tv.pt.competitions["liga-portugal"] = {
      channels: ["Sport TV"],
      exceptions: [{ team: "fc-porto", away: true, channels: ["Away TV"] }],
    };
    expect(applyTv(newMatch(), tv).tvPt?.channels).toEqual(["Away TV"]);
  });

  it("an exception with no flag applies to either side", () => {
    const tv = newConfig();
    tv.pt.competitions["liga-portugal"] = {
      channels: ["Sport TV"],
      exceptions: [{ team: "fc-porto", channels: ["Either TV"] }],
    };
    expect(applyTv(newMatch(), tv).tvPt?.channels).toEqual(["Either TV"]);
  });

  it("uses the plain competition channels when no exception matches", () => {
    const match = newMatch({ home: { id: "sc-braga", name: "Braga" } });
    expect(applyTv(match, newConfig()).tvPt).toEqual({
      channels: ["Sport TV"],
      confidence: "likely",
    });
  });

  it("has no tvPt for an empty or missing competition", () => {
    expect(applyTv(newMatch({ competitionId: "empty-league" }), newConfig()).tvPt).toBeUndefined();
    expect(applyTv(newMatch({ competitionId: "nowhere" }), newConfig()).tvPt).toBeUndefined();
  });
});

describe("applyTv, abroad", () => {
  it("lists gb, es, us in that order, all likely", () => {
    const result = applyTv(newMatch(), newConfig());
    expect(result.tvAbroad?.map((a) => a.country)).toEqual(["gb", "es", "us"]);
    expect(result.tvAbroad?.every((a) => a.confidence === "likely")).toBe(true);
  });

  it("keeps the provider's US listing over the US map, in order", () => {
    const match = newMatch({
      tvAbroad: [{ country: "us", channels: ["USA Net"], confidence: "confirmed" }],
    });
    const result = applyTv(match, newConfig());
    expect(result.tvAbroad).toEqual([
      { country: "gb", channels: ["Premier Sports"], confidence: "likely" },
      { country: "es", channels: ["DAZN"], confidence: "likely" },
      { country: "us", channels: ["USA Net"], confidence: "confirmed" },
    ]);
  });

  it("leaves out a country with no channels, and the field when all are empty", () => {
    const tv = newConfig();
    tv.abroad.countries.gb = {};
    tv.abroad.countries.us = {};
    expect(applyTv(newMatch(), tv).tvAbroad?.map((a) => a.country)).toEqual(["es"]);
    tv.abroad.countries.es = {};
    expect(applyTv(newMatch(), tv).tvAbroad).toBeUndefined();
  });

  it("applies the same exception rules as Portugal", () => {
    const tv = newConfig();
    tv.abroad.countries.gb = {
      "liga-portugal": {
        channels: ["Premier Sports"],
        exceptions: [{ team: "sl-benfica", home: true, channels: ["Benfica TV"] }],
      },
    };
    expect(applyTv(newMatch(), tv).tvAbroad?.[0]?.channels).toEqual(["Benfica TV"]);
  });
});

describe("applyTv, idempotence", () => {
  it("gives the same result when run twice", () => {
    const match = newMatch({
      tvAbroad: [{ country: "us", channels: ["USA Net"], confidence: "confirmed" }],
    });
    const once = applyTv(match, newConfig());
    expect(applyTv(once, newConfig())).toEqual(once);
  });

  it("drops stale likely entries and tvPt when the config no longer has them", () => {
    const once = applyTv(newMatch(), newConfig());
    const emptied = newConfig();
    emptied.pt.competitions = {};
    emptied.abroad.countries = { gb: {}, es: {}, us: {} };
    const again = applyTv(once, emptied);
    expect(again.tvPt).toBeUndefined();
    expect(again.tvAbroad).toBeUndefined();
  });
});

describe("applyTv, national teams", () => {
  function nationalConfig(): TvConfig {
    const tv = newConfig();
    tv.pt.competitions["nations-league"] = { channels: ["Sport TV"], exceptions: [] };
    tv.pt.national_teams = { portugal: { channels: ["RTP", "SIC"] } };
    return tv;
  }

  const portugalAway = newMatch({
    competitionId: "nations-league",
    home: { id: "poland", name: "Poland" },
    away: { id: "portugal", name: "Portugal" },
  });

  it("gives a national team's channels, likely, ahead of the competition's", () => {
    expect(applyTv(portugalAway, nationalConfig(), true).tvPt).toEqual({
      channels: ["RTP", "SIC"],
      confidence: "likely",
    });
  });

  it("uses the competition's map when no team of the match has channels", () => {
    const match = newMatch({
      competitionId: "nations-league",
      home: { id: "poland", name: "Poland" },
      away: { id: "croatia", name: "Croatia" },
    });
    expect(applyTv(match, nationalConfig(), true).tvPt?.channels).toEqual(["Sport TV"]);
  });

  it("ignores national_teams outside a Tier N competition", () => {
    expect(applyTv(portugalAway, nationalConfig()).tvPt?.channels).toEqual(["Sport TV"]);
  });

  it("an override still wins", () => {
    const tv = nationalConfig();
    tv.overrides.overrides["espn-1"] = ["Sport TV 1"];
    expect(applyTv(portugalAway, tv, true).tvPt).toEqual({
      channels: ["Sport TV 1"],
      confidence: "confirmed",
    });
  });
});
