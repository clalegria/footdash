import { describe, expect, it } from "vitest";
import type { Team } from "../model.js";
import { localiseTeams, teamNameFor } from "./teamNames.js";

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
