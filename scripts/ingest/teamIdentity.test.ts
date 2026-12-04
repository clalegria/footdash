import { describe, expect, it } from "vitest";
import type { Team } from "../../src/model.js";
import { loadTeams } from "../lib/config.js";
import {
  createTeamResolver,
  resolveTeamByName,
  resolveTeamId,
  slugify,
  uniqueTeams,
} from "./teamIdentity.js";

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
  it("fills a missing colour from a later duplicate, without changing the input", () => {
    const make = (name: string, colour?: string): Team => ({
      id: "a",
      name,
      shortName: name,
      abbreviation: "",
      links: {},
      ...(colour === undefined ? {} : { colour }),
    });
    const first = make("Standings A");
    const result = uniqueTeams([
      first,
      make("Scoreboard A", "#008127"),
      make("Later A", "#111111"),
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]?.name).toBe("Standings A");
    expect(result[0]?.colour).toBe("#008127");
    expect(first.colour).toBeUndefined();
  });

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

describe("resolveTeamByName", () => {
  const teams = loadTeams().teams;
  const configTeams = {
    "fc-porto": { name: "FC Porto", aliases: ["Porto", "Futebol Clube do Porto"], providers: {} },
    "fc-famalicao": { name: "FC Famalicão", aliases: ["Famalicão"], providers: {} },
    // Two config teams that both answer to "Sporting": an ambiguous name.
    "sporting-cp": { name: "Sporting CP", aliases: ["Sporting"], providers: {} },
    "sporting-gijon": { name: "Sporting de Gijón", aliases: ["Sporting"], providers: {} },
  };
  const known = (id: string, name: string, shortName = name): Team => ({
    id,
    name,
    shortName,
    abbreviation: "KNW",
    crestUrl: `https://example.test/${id}.png`,
    country: "pt",
    links: {},
  });

  it("a config alias gives the config slug, comparing without accents or case", () => {
    expect(resolveTeamByName("Porto", undefined, "taca-da-liga", configTeams, []).team.id).toBe(
      "fc-porto",
    );
    const famalicao = resolveTeamByName("Famalicao", undefined, "taca-da-liga", configTeams, []);
    expect(famalicao.team.id).toBe("fc-famalicao");
    expect(famalicao.note).toBeNull();
  });

  it("a config match returns the known team with that slug, crest and country included", () => {
    const porto = known("fc-porto", "FC Porto");
    const result = resolveTeamByName("Porto", "https://badge.test/p.png", "x", configTeams, [
      porto,
    ]);
    expect(result.team).toBe(porto);
  });

  it("a config match with no known team builds one from the provider under the config slug", () => {
    const { team } = resolveTeamByName("Porto", "https://badge.test/p.png", "x", configTeams, []);
    expect(team).toEqual({
      id: "fc-porto",
      name: "Porto",
      shortName: "Porto",
      abbreviation: "FCP",
      crestUrl: "https://badge.test/p.png",
      links: {},
    });
  });

  it("without a config match, one known team by id, name or short name is used as it is", () => {
    const maritimo = known("cs-maritimo-1", "CS Marítimo", "Marítimo");
    const other = known("gil-vicente", "Gil Vicente");
    for (const name of ["CS Marítimo", "Maritimo", "cs-maritimo-1"]) {
      const result = resolveTeamByName(name, undefined, "x", configTeams, [other, maritimo]);
      expect(result.team, name).toBe(maritimo);
      expect(result.note, name).toBeNull();
    }
  });

  it("an unknown name gets its slug, a team built from the provider and a note naming it", () => {
    const result = resolveTeamByName("Estrela da Amadora", "", "taca-da-liga", configTeams, []);
    expect(result.team).toEqual({
      id: "estrela-da-amadora",
      name: "Estrela da Amadora",
      shortName: "Estrela da Amadora",
      abbreviation: "EST",
      links: {},
    });
    expect(result.note).toContain('TheSportsDB "Estrela da Amadora" (taca-da-liga)');
    expect(result.note).toContain("estrela-da-amadora");
    expect(result.note).toContain("config/teams.yaml");
  });

  it("a name matching two config teams is ambiguous: slug of the name, note listing both", () => {
    const result = resolveTeamByName("Sporting", undefined, "x", configTeams, []);
    expect(result.team.id).toBe("sporting");
    expect(result.note).toContain("sporting-cp");
    expect(result.note).toContain("sporting-gijon");
  });

  it("a name matching two known teams is ambiguous too", () => {
    const first = known("a-1", "Academica");
    const second = known("a-2", "Académica");
    const result = resolveTeamByName("Academica", undefined, "x", {}, [first, second]);
    expect(result.team.id).toBe("academica");
    expect(result.note).toContain("a-1, a-2");
  });

  it("two known entries with the same id are one team, not ambiguous", () => {
    const first = known("gil-vicente", "Gil Vicente");
    const second = known("gil-vicente", "Gil Vicente FC", "Gil Vicente");
    const result = resolveTeamByName("Gil Vicente", undefined, "x", {}, [first, second]);
    expect(result.team).toBe(first);
    expect(result.note).toBeNull();
  });

  it("never matches fuzzily", () => {
    const result = resolveTeamByName("Porto B", undefined, "x", configTeams, [
      known("fc-porto", "FC Porto"),
    ]);
    expect(result.team.id).toBe("porto-b");
    expect(result.note).not.toBeNull();
  });

  it("matches every real config alias to its own slug", () => {
    for (const [slug, team] of Object.entries(teams)) {
      for (const alias of [team.name, ...team.aliases]) {
        const result = resolveTeamByName(alias, undefined, "x", { [slug]: team }, []);
        expect(result.team.id, alias).toBe(slug);
      }
    }
  });
});
