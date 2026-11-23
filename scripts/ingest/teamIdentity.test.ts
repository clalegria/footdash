import { describe, expect, it } from "vitest";
import type { Team } from "../../src/model.js";
import { loadTeams } from "../lib/config.js";
import { createTeamResolver, resolveTeamId, slugify, uniqueTeams } from "./teamIdentity.js";

describe("slugify", () => {
  it("lowercases, strips accents and turns other characters into dashes", () => {
    expect(slugify("Atlético de Madrid")).toBe("atletico-de-madrid");
    expect(slugify("C.D. Nacional")).toBe("c-d-nacional");
    expect(slugify("  Paris Saint-Germain ")).toBe("paris-saint-germain");
  });
});

describe("resolveTeamId", () => {
  const teams = loadTeams().teams;

  it("uses the slug from config/teams.yaml when the ESPN id is mapped", () => {
    const [slug, team] =
      Object.entries(teams).find(([, t]) => t.providers.espn !== undefined) ?? [];
    expect(slug).toBeDefined();
    const resolver = createTeamResolver(teams);
    // The ESPN name is deliberately different: the id decides, not the name.
    expect(resolveTeamId(resolver, String(team?.providers.espn), "Some Other Name")).toBe(slug);
    expect(resolver.collisions).toEqual([]);
  });

  it("makes a slug from the name for an unmapped team, and is stable on repeat", () => {
    const resolver = createTeamResolver(teams);
    expect(resolveTeamId(resolver, "99999", "Estrela da Amadora")).toBe("estrela-da-amadora");
    expect(resolveTeamId(resolver, "99999", "Estrela da Amadora")).toBe("estrela-da-amadora");
    expect(resolver.collisions).toEqual([]);
  });

  it("keeps the first team's slug and suffixes the second, recording the clash", () => {
    const resolver = createTeamResolver(teams);
    // Ids far above ESPN's real ones, so they never hit a team mapped in config/teams.yaml.
    expect(resolveTeamId(resolver, "900111", "Sporting")).toBe("sporting");
    expect(resolveTeamId(resolver, "900222", "Sporting")).toBe("sporting-900222");
    expect(resolveTeamId(resolver, "900222", "Sporting")).toBe("sporting-900222");
    expect(resolver.collisions).toHaveLength(1);
    expect(resolver.collisions[0]).toContain("900222");
  });

  it("never lets an unmapped team take a slug that config/teams.yaml owns", () => {
    const resolver = createTeamResolver(teams);
    const slug = Object.keys(teams)[0] ?? "";
    // A different ESPN id whose name slugifies to a configured slug.
    expect(resolveTeamId(resolver, "88888", slug)).toBe(`${slug}-88888`);
    expect(resolver.collisions).toHaveLength(1);
  });
});

describe("uniqueTeams", () => {
  it("keeps the first team for each id", () => {
    const make = (id: string, name: string): Team => ({
      id,
      name,
      shortName: name,
      abbreviation: "",
      links: {},
    });
    const result = uniqueTeams([make("a", "First A"), make("b", "B"), make("a", "Second A")]);
    expect(result.map((team) => team.name)).toEqual(["First A", "B"]);
  });
});
