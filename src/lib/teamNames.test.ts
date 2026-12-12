import { describe, expect, it } from "vitest";
import type { Team } from "../model.js";
import { localiseTeams, settingsTeams, teamNameFor } from "./teamNames.js";

function team(id: string, name: string, overrides: Partial<Team> = {}): Team {
  return {
    id,
    name,
    shortName: name,
    abbreviation: id.slice(0, 3).toUpperCase(),
    links: {},
    ...overrides,
  };
}

const spain = team("spain", "Spain", { national: true, country: "es" });

describe("teamNameFor", () => {
  it("gives a national team's Portuguese country name in PT and ESPN's name in EN", () => {
    expect(teamNameFor(spain, "pt")).toBe("Espanha");
    expect(teamNameFor(spain, "en")).toBe("Spain");
  });

  it("keeps the name when the country is unknown or missing", () => {
    expect(teamNameFor(team("x", "Atlantis", { national: true, country: "zz" }), "pt")).toBe(
      "Atlantis",
    );
    expect(teamNameFor(team("y", "Nowhere", { national: true }), "pt")).toBe("Nowhere");
  });

  it("never renames a club, even with a country", () => {
    expect(teamNameFor(team("fc-porto", "FC Porto", { country: "pt" }), "pt")).toBe("FC Porto");
  });

  it("drops a national youth team's age in EN, and falls back to the name without it in PT", () => {
    const franceU21 = team("france-u21", "France U21", { national: true, country: "fr" });
    expect(teamNameFor(franceU21, "en")).toBe("France");
    expect(teamNameFor(franceU21, "pt")).toBe("França");
    const unknown = team("atlantis-u20", "Atlantis U-20", { national: true, country: "zz" });
    expect(teamNameFor(unknown, "pt")).toBe("Atlantis");
    expect(teamNameFor(unknown, "en")).toBe("Atlantis");
  });

  it("gives a club its Portuguese name in PT only, and a club without one keeps its name", () => {
    const napoli = team("napoli", "Napoli", { namePt: "Nápoles" });
    expect(teamNameFor(napoli, "pt")).toBe("Nápoles");
    expect(teamNameFor(napoli, "en")).toBe("Napoli");
    expect(teamNameFor(team("roma", "Roma"), "pt")).toBe("Roma");
  });

  it("keeps a club's U20 in its name", () => {
    const castanhal = team("castanhal-u20", "Castanhal U20");
    expect(teamNameFor(castanhal, "en")).toBe("Castanhal U20");
    expect(teamNameFor(castanhal, "pt")).toBe("Castanhal U20");
  });
});

describe("localiseTeams", () => {
  it("renames national teams' name and shortName in PT only", () => {
    const club = team("fc-porto", "FC Porto", { country: "pt" });
    const [renamed, same] = localiseTeams([spain, club], "pt");
    expect(renamed).toMatchObject({ name: "Espanha", shortName: "Espanha" });
    expect(same).toBe(club);
    expect(localiseTeams([spain], "en")[0]).toBe(spain);
  });
});

describe("localiseTeams clubs", () => {
  it("renames a club with a Portuguese name in PT (name and shortName), not in EN", () => {
    const napoli = team("napoli", "Napoli", { shortName: "Napoli", namePt: "Nápoles" });
    expect(localiseTeams([napoli], "pt")[0]).toMatchObject({
      name: "Nápoles",
      shortName: "Nápoles",
    });
    expect(localiseTeams([napoli], "en")[0]).toBe(napoli);
    expect(settingsTeams([napoli], "pt")[0]).toMatchObject({ name: "Nápoles" });
  });

  it("replaces the short name in PT when the Portuguese name equals the full name", () => {
    const boro = team("middlesbrough", "Middlesbrough", {
      shortName: "Boro",
      namePt: "Middlesbrough",
    });
    expect(localiseTeams([boro], "pt")[0]).toMatchObject({ shortName: "Middlesbrough" });
  });

  it("leaves a club without a Portuguese name untouched, short name included", () => {
    const city = team("manchester-city", "Manchester City", { shortName: "Man City" });
    expect(localiseTeams([city], "pt")[0]).toBe(city);
    expect(localiseTeams([city], "en")[0]).toBe(city);
  });
});

describe("settingsTeams", () => {
  const portugalU21 = team("portugal-u21", "Portugal U21", {
    shortName: "Portugal",
    national: true,
    country: "pt",
  });

  it("keeps a youth side's age in PT, in name and shortName", () => {
    expect(settingsTeams([portugalU21], "pt")[0]).toMatchObject({
      name: "Portugal Sub-21",
      shortName: "Portugal Sub-21",
    });
  });

  it("names a senior side by its country, and leaves EN and clubs as ESPN names them", () => {
    const club = team("fc-porto", "FC Porto", { country: "pt" });
    const [senior, same] = settingsTeams([spain, club], "pt");
    expect(senior).toMatchObject({ name: "Espanha" });
    expect(same).toBe(club);
    expect(settingsTeams([spain], "en")[0]).toBe(spain);
  });

  it("keeps a youth side's age in EN too", () => {
    const franceU21 = team("france-u21", "France U21", {
      shortName: "France",
      national: true,
      country: "fr",
    });
    expect(settingsTeams([franceU21], "en")[0]).toMatchObject({
      name: "France U21",
      shortName: "France U21",
    });
    expect(settingsTeams([franceU21], "pt")[0]).toMatchObject({ name: "França Sub-21" });
  });
});
