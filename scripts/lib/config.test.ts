import { describe, expect, it } from "vitest";
import {
  competitionSchema,
  cupProblems,
  loadBroadcastersAbroad,
  loadBroadcastersPt,
  loadCompetitions,
  loadFeeds,
  loadHighlightChannels,
  loadHighlightOverrides,
  loadNationalTeams,
  loadTeams,
  loadTvOverrides,
  roundSizeProblems,
} from "./config.js";

// These read the real files in config/, so a bad edit there fails `pnpm test`
// (and CI) before it can break an ingest run.
describe("config files", () => {
  it("feeds.yaml is valid, ids are unique and each source has a url or a channel", () => {
    const { sources } = loadFeeds();
    const ids = sources.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const source of sources) {
      expect(source.url === undefined, source.id).not.toBe(source.channel_id === undefined);
      expect(source.column === "youtube", source.id).toBe(source.channel_id !== undefined);
      if (source.spotify_show !== undefined) expect(source.column, source.id).toBe("podcasts");
    }
  });

  it("competitions.yaml is valid and ids are unique", () => {
    const { competitions } = loadCompetitions();
    const ids = competitions.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("friendlies has no card", () => {
    const friendlies = loadCompetitions().competitions.find((c) => c.id === "friendlies");
    expect(friendlies?.card).toBe(false);
  });

  it("the FIFA club competitions are occasional secondary cups", () => {
    const all = loadCompetitions().competitions;
    for (const id of ["intercontinental-cup", "club-world-cup"]) {
      const config = all.find((c) => c.id === id);
      expect(config?.occasional).toBe(true);
      expect(config?.view).toBe("secondary");
    }
    expect(all.find((c) => c.id === "premier-league")?.occasional).toBeUndefined();
  });

  it("highlight-channels.yaml is valid and names only known competitions", () => {
    const known = new Set(loadCompetitions().competitions.map((c) => c.id));
    for (const channel of loadHighlightChannels().channels) {
      for (const competitionId of channel.competitions) {
        expect(known, `${channel.name} → ${competitionId}`).toContain(competitionId);
      }
    }
  });

  it("rounds parse as thresholds for the cups and nowhere else are required", () => {
    const { competitions } = loadCompetitions();
    const rounds = (id: string) => competitions.find((c) => c.id === id)?.rounds;
    expect(rounds("champions-league")).toEqual({ main_from: "playoff" });
    expect(rounds("europa-league")).toEqual({
      secondary_from: "playoff",
      main_from: "quarter-final",
    });
    expect(rounds("conference-league")?.main_from).toBe("semi-final");
    expect(rounds("libertadores")?.secondary_from).toBe("round-of-16");
    expect(rounds("liga-portugal")).toBeUndefined();
  });

  it("rounds take any round id, either key alone, but nothing else", () => {
    const base = { id: "x", name: "X", code: "X", tier: "A", type: "cup", providers: {} };
    const ok = (rounds: unknown) => competitionSchema.safeParse({ ...base, rounds }).success;
    expect(ok({ main_from: "final" })).toBe(true);
    expect(ok({ secondary_from: "4th-round" })).toBe(true);
    expect(ok({ secondary_from: "quarter-final", main_from: "final" })).toBe(true);
    expect(ok({})).toBe(true);
    expect(ok({ final: "main" })).toBe(false);
    expect(ok({ main_from: 3 })).toBe(false);
  });

  it("round_sizes and providers.thesportsdb parse, keeping the round order", () => {
    const { competitions } = loadCompetitions();
    const cup = competitions.find((c) => c.providers.thesportsdb !== undefined);
    expect(cup?.providers.thesportsdb).toEqual(expect.any(Number));
    const sizes = Object.keys(cup?.round_sizes ?? {});
    for (const roundId of [cup?.rounds?.secondary_from, cup?.rounds?.main_from]) {
      if (roundId !== undefined) {
        expect(sizes).toContain(roundId);
      }
    }
  });

  it("espn_assists defaults to true and is off for the leagues and cups ESPN gives none for", () => {
    const base = { id: "x", name: "X", code: "X", tier: "A", type: "league", providers: {} };
    const parsed = competitionSchema.parse(base);
    expect(parsed.espn_assists).toBe(true);
    const off = loadCompetitions()
      .competitions.filter((c) => !c.espn_assists)
      .map((c) => c.providers.espn);
    expect(off.sort()).toEqual([
      "aut.1",
      "bel.1",
      "bra.copa_do_brazil",
      "bra.supercopa_do_brazil",
      "fifa.friendly",
      "gre.1",
      "ned.cup",
      "ned.supercup",
      "sco.1",
      "sco.cis",
      "sco.tennents",
      "tur.1",
    ]);
  });

  it("qualifying_rounds defaults to none and is set for the Libertadores", () => {
    const base = { id: "x", name: "X", code: "X", tier: "A", type: "league", providers: {} };
    expect(competitionSchema.parse(base).qualifying_rounds).toEqual([]);
    expect(competitionSchema.safeParse({ ...base, qualifying_rounds: "first-stage" }).success).toBe(
      false,
    );
    const libertadores = loadCompetitions().competitions.find((c) => c.id === "libertadores");
    expect(libertadores?.qualifying_rounds).toContain("first-stage");
  });

  describe("roundSizeProblems", () => {
    const base = { id: "x", name: "X", code: "X", tier: "C", type: "cup" };
    const parse = (extra: object) =>
      competitionSchema.safeParse({ ...base, providers: {}, ...extra });

    it("every competition of competitions.yaml is consistent", () => {
      for (const competition of loadCompetitions().competitions) {
        expect(roundSizeProblems(competition), competition.id).toEqual([]);
      }
    });

    it("a TheSportsDB competition needs round_sizes", () => {
      expect(parse({ providers: { thesportsdb: 1 } }).success).toBe(false);
      const ok = parse({ providers: { thesportsdb: 1 }, round_sizes: { final: 1 } });
      expect(ok.success).toBe(true);
    });

    it("each rounds threshold must be a round_sizes key, and sizes are positive whole numbers", () => {
      const sizes = { "semi-final": 2, final: 1 };
      expect(parse({ rounds: { main_from: "final" }, round_sizes: sizes }).success).toBe(true);
      expect(
        parse({ rounds: { secondary_from: "semi-final", main_from: "final" }, round_sizes: sizes })
          .success,
      ).toBe(true);
      expect(parse({ rounds: { main_from: "quarter-final" }, round_sizes: sizes }).success).toBe(
        false,
      );
      expect(
        parse({ rounds: { secondary_from: "quarter-final" }, round_sizes: sizes }).success,
      ).toBe(false);
      expect(parse({ round_sizes: { final: 0 } }).success).toBe(false);
      expect(parse({ round_sizes: { final: 1.5 } }).success).toBe(false);
    });

    it("keeps the YAML key order of round_sizes", () => {
      const result = parse({ round_sizes: { "quarter-final": 4, "semi-final": 2, final: 1 } });
      expect(result.success && Object.keys(result.data.round_sizes ?? {})).toEqual([
        "quarter-final",
        "semi-final",
        "final",
      ]);
    });
  });

  it("every cups entry of competitions.yaml is a cup, listed by one league only", () => {
    expect(cupProblems(loadCompetitions().competitions)).toEqual([]);
  });

  describe("cupProblems", () => {
    const entry = (id: string, type: "league" | "cup" | "tournament", cups?: string[]) =>
      competitionSchema.parse({
        id,
        name: id,
        code: id,
        tier: "A",
        type,
        providers: {},
        ...(cups === undefined ? {} : { cups }),
      });

    it("accepts a cup listed by one league", () => {
      expect(cupProblems([entry("l", "league", ["c"]), entry("c", "cup")])).toEqual([]);
    });

    it("rejects an unknown id, a non-cup and a cup listed twice", () => {
      expect(cupProblems([entry("l", "league", ["nope"])])).toHaveLength(1);
      expect(cupProblems([entry("l", "league", ["t"]), entry("t", "tournament")])).toHaveLength(1);
      const twice = [entry("a", "league", ["c"]), entry("b", "league", ["c"]), entry("c", "cup")];
      expect(cupProblems(twice)).toHaveLength(1);
    });
  });

  it("highlight-channels.yaml has positive keep_days and max_hours_after_kickoff", () => {
    const file = loadHighlightChannels();
    expect(file.keep_days).toBeGreaterThan(0);
    expect(file.max_hours_after_kickoff).toBeGreaterThan(0);
  });

  it("every competition has a code, and cut_lines are positive and ascending", () => {
    for (const competition of loadCompetitions().competitions) {
      expect(competition.code, competition.id).not.toBe("");
      const lines = competition.cut_lines;
      expect(
        lines.every((line) => line > 0),
        competition.id,
      ).toBe(true);
      expect(lines, competition.id).toEqual([...lines].sort((a, b) => a - b));
    }
  });

  it("every competition has a known tiebreak, goal difference by default", () => {
    for (const competition of loadCompetitions().competitions) {
      expect(["goal-difference", "head-to-head", "wins"], competition.id).toContain(
        competition.tiebreak,
      );
    }
  });

  it("europa-league and conference-league are Tier A in the secondary view", () => {
    const { competitions } = loadCompetitions();
    for (const id of ["europa-league", "conference-league"]) {
      const competition = competitions.find((c) => c.id === id);
      expect(competition?.tier, id).toBe("A");
      expect(competition?.view, id).toBe("secondary");
    }
  });

  it("view, when given, is main, secondary or national", () => {
    for (const competition of loadCompetitions().competitions) {
      if (competition.view === undefined) continue;
      expect(["main", "secondary", "national"], competition.id).toContain(competition.view);
    }
  });

  it("teams.yaml is valid, and favourites, follow and derbies name known teams", () => {
    const file = loadTeams();
    const known = new Set(Object.keys(file.teams));
    for (const id of [...file.favourites, ...file.follow, ...file.derbies.flat()]) {
      expect(known, id).toContain(id);
    }
    expect(file.week_window_days.past).toBeGreaterThan(0);
    expect(file.week_window_days.future).toBeGreaterThan(0);
  });

  it("name_pt is optional: the Champions League has one, Liga Portugal none", () => {
    const { competitions } = loadCompetitions();
    expect(competitions.find((c) => c.id === "champions-league")?.name_pt).toBe(
      "Liga dos Campeões",
    );
    expect(competitions.find((c) => c.id === "liga-portugal")?.name_pt).toBeUndefined();
  });

  it("national_refetch_days is a positive number of days", () => {
    expect(loadCompetitions().national_refetch_days).toBe(7);
  });

  it("national_favourites and national_follow load", () => {
    const file = loadTeams();
    expect(file.national_favourites).toContain("portugal");
    expect(file.national_follow.length).toBeGreaterThan(0);
  });

  it("national-teams.yaml maps FIFA codes to flag codes, and Norway loads as the string no", () => {
    const { flags } = loadNationalTeams();
    expect(flags.POR).toBe("pt");
    expect(flags.NOR).toBe("no");
    for (const [code, flag] of Object.entries(flags)) {
      expect(flag, code).toMatch(/^[a-z]{2}(-[a-z]{3})?$/);
    }
  });

  it("broadcasters-pt.yaml national_teams loads Portugal's channels", () => {
    expect(loadBroadcastersPt().national_teams.portugal?.channels.length).toBeGreaterThan(0);
  });

  it("teams.yaml countries are flag codes, and Norway loads as the string no", () => {
    const { countries } = loadTeams();
    for (const [slug, code] of Object.entries(countries)) {
      expect(code, slug).toMatch(/^[a-z]{2}(-[a-z]{3})?$/);
    }
    expect(countries["viking-fk"]).toBe("no");
  });

  it("teams.yaml name_fixes give a short or a name, and names_pt are plain strings", () => {
    const { name_fixes: fixes, names_pt: namesPt } = loadTeams();
    for (const [slug, fix] of Object.entries(fixes)) {
      expect(fix.short !== undefined || fix.name !== undefined, slug).toBe(true);
    }
    for (const [slug, name] of Object.entries(namesPt)) {
      expect(name.length, slug).toBeGreaterThan(0);
    }
    expect(fixes.leixoes?.short).toBe("Leixões");
    expect(namesPt.napoli).toBe("Nápoles");
  });

  it("the TV files are valid and name only known competitions and teams", () => {
    const competitions = new Set(loadCompetitions().competitions.map((c) => c.id));
    const teams = new Set(Object.keys(loadTeams().teams));
    const maps = [
      loadBroadcastersPt().competitions,
      ...Object.values(loadBroadcastersAbroad().countries),
    ];
    for (const map of maps) {
      for (const [competitionId, entry] of Object.entries(map)) {
        expect(competitions, competitionId).toContain(competitionId);
        for (const exception of entry.exceptions) {
          expect(teams, `${competitionId} → ${exception.team}`).toContain(exception.team);
        }
      }
    }
    expect(loadTvOverrides().overrides).toBeDefined();
    expect(loadHighlightOverrides().overrides).toBeDefined();
  });

  it("no two teams share an ESPN id", () => {
    const ids = Object.values(loadTeams().teams)
      .map((team) => team.providers.espn)
      .filter((id) => id !== undefined);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
