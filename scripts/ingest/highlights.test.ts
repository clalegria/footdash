import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Match, MatchStatus, Team } from "../../src/model.js";
import { loadHighlightChannels, loadTeams } from "../lib/config.js";
import { mergeHighlights, type StoredVideo } from "./highlightStore.js";
import {
  applyHighlights,
  classifyTitle,
  type HighlightsInput,
  isHighlightTitle,
  looseText,
  normalizeText,
} from "./highlights.js";
import { type ChannelFetch, parseFeed } from "./providers/youtube/parse.js";

const config = loadHighlightChannels();
const teamsFile = loadTeams();
const HOUR_MS = 60 * 60 * 1000;
const now = new Date("2026-11-23T12:00:00Z");
const FIXTURE_DIR = join(import.meta.dirname, "..", "..", "tests", "fixtures", "youtube");

const aliases: Record<string, string[]> = Object.fromEntries(
  Object.entries(teamsFile.teams).map(([id, team]) => [id, team.aliases]),
);

/** Fixture file → the channel's name in config/highlight-channels.yaml. */
const FIXTURE_CHANNELS: Record<string, string> = {
  dazn: "DAZN Portugal",
  laliga: "LaLiga",
  ligue1: "Ligue 1",
  sporttv: "Sport TV",
  bundesliga: "Bundesliga",
};

for (const name of Object.values(FIXTURE_CHANNELS)) {
  if (!config.channels.some((channel) => channel.name === name)) {
    throw new Error(`config/highlight-channels.yaml has no channel "${name}"`);
  }
}

function fixtureVideos(): StoredVideo[] {
  const fetches: ChannelFetch[] = Object.entries(FIXTURE_CHANNELS).map(([file, channel]) => {
    const parsed = parseFeed(readFileSync(join(FIXTURE_DIR, `uulf-${file}-20261123.xml`), "utf8"));
    if (!parsed.ok) throw new Error(parsed.error);
    return { status: "ok", channel, videos: parsed.data };
  });
  return mergeHighlights(null, fetches, config.keep_days, now).videos;
}

function team(id: string, name: string, shortName = name): Team {
  return { id, name, shortName, abbreviation: id.slice(0, 3).toUpperCase(), links: {} };
}

function match(
  id: string,
  competitionId: string,
  home: Team,
  away: Team,
  kickoffUtc: string,
  status: MatchStatus = "FINISHED",
): Match {
  return {
    id,
    competitionId,
    kickoffUtc,
    status,
    home: { id: home.id, name: home.name },
    away: { id: away.id, name: away.name },
    importance: 0,
    source: "espn",
  };
}

function vid(id: string, title: string, publishedUtc: string, channel: string): StoredVideo {
  return { id, title, publishedUtc, channel };
}

function input(videos: StoredVideo[], overrides: Partial<HighlightsInput> = {}): HighlightsInput {
  return {
    videos,
    channels: config.channels,
    aliases,
    maxHours: config.max_hours_after_kickoff,
    overrides: {},
    ...overrides,
  };
}

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

// Teams of the recorded feeds.
const getafe = team("getafe", "Getafe");
const atletico = team("atletico-madrid", "Atlético Madrid");
const osasuna = team("osasuna", "Osasuna");
const malaga = team("malaga", "Málaga");
const nice = team("nice", "Nice");
const psg = team("paris-saint-germain", "Paris Saint-Germain", "PSG");
const union = team("union-berlin", "1. FC Union Berlin", "Union Berlin");
const leipzig = team("rb-leipzig", "RB Leipzig", "RB Leipzig");

const getafeAtletico = match("m-gea", "la-liga", getafe, atletico, "2026-11-22T20:00:00Z");
const osasunaMalaga = match("m-osm", "la-liga", osasuna, malaga, "2026-11-22T17:30:00Z");
const nicePsg = match("m-nps", "ligue-1", nice, psg, "2026-11-21T16:15:00Z");
const unionLeipzig = match("m-ulz", "bundesliga", union, leipzig, "2026-11-21T14:30:00Z");
const allTeams = [getafe, atletico, osasuna, malaga, nice, psg, union, leipzig];
const fixtureMatches = [getafeAtletico, osasunaMalaga, nicePsg, unionLeipzig];

function byId(matches: Match[], id: string): Match {
  const found = matches.find((m) => m.id === id);
  if (found === undefined) throw new Error(`no match ${id}`);
  return found;
}

describe("normalizeText", () => {
  it("lowercases, strips accents and collapses punctuation", () => {
    expect(normalizeText("Résumé!  ATLÉTICO de Madrid | LALIGA")).toBe(
      "resume atletico de madrid laliga",
    );
  });

  it("splits on apostrophes and dashes", () => {
    expect(normalizeText("M'GLADBACH - DORTMUND")).toBe("m gladbach dortmund");
  });

  it("folds Turkish letters, the dotless i included", () => {
    expect(normalizeText("Kasımpaşa - Beşiktaş | MAÇ ÖZETİ")).toBe("kasimpasa besiktas mac ozeti");
  });
});

describe("classifyTitle on beIN Türkiye and club channels", () => {
  it("is highlight for Özet, excluded for statements, goal reels, panels, women and reserves", () => {
    expect(
      classifyTitle("Konyaspor - Beşiktaş - Highlights/Özet | Trendyol Süper Lig - 2026/27"),
    ).toBe("highlight");
    expect(
      classifyTitle("Konyaspor - Beşiktaş | 12. HAFTA MAÇ ÖZETİ | Trendyol Süper Lig - 2026/27"),
    ).toBe("highlight");
    expect(
      classifyTitle("Konyaspor - Beşiktaş Maç Sonu Teknik Direktör İlhan Palut'un Açıklamaları"),
    ).toBe("excluded");
    expect(classifyTitle("Geçmişten Günümüze Beşiktaş - Galatasaray Maçlarının Golleri")).toBe(
      "excluded",
    );
    expect(
      classifyTitle(
        "Konyaspor - Beşiktaş | Trabzonspor - Eyüpspor Maçlarının Tartışmalı Pozisyonları | Trio",
      ),
    ).toBe("excluded");
    expect(classifyTitle("Taraftar Bu Hafta Konyaspor - Beşiktaş Maçında")).toBe("excluded");
    expect(classifyTitle("Highlights Ajax Vrouwen - ADO Den Haag | Vrouwen Eredivisie")).toBe(
      "excluded",
    );
    expect(classifyTitle("Highlights Jong Ajax - Jong AZ | Keuken Kampioen Divisie")).toBe(
      "excluded",
    );
    expect(
      classifyTitle(
        "ÖZET | Beşiktaş Fuzul - Fenerbahçe Tarfin | Türkiye Sigorta Basketbol Süper Ligi",
      ),
    ).toBe("excluded");
  });
});

// Real titles from the CONMEBOL Libertadores channel (@libertadoresbr), 2026-09 to 2026-11.
describe("classifyTitle on CONMEBOL Libertadores", () => {
  it("keeps the men's MELHORES MOMENTOS", () => {
    expect(
      classifyTitle("PALMEIRAS X ESTUDIANTES | MELHORES MOMENTOS | CONMEBOL LIBERTADORES 2026"),
    ).toBe("highlight");
  });

  it("excludes goal and shoot-out clips that name both teams", () => {
    expect(
      classifyTitle("GOLS | LDU QUITO X PALMEIRAS | QUARTAS DE FINAL | CONMEBOL LIBERTADORES 2026"),
    ).toBe("excluded");
    expect(
      classifyTitle("GOL | PALMEIRAS X ESTUDIANTES | FINAL | CONMEBOL LIBERTADORES 2026"),
    ).toBe("excluded");
    expect(
      classifyTitle("DISPUTA DE PÊNALTIS | PALMEIRAS X FLUMINENSE | CONMEBOL LIBERTADORES 2026"),
    ).toBe("excluded");
  });

  it("excludes the women's competition and futsal, in both spellings", () => {
    expect(
      classifyTitle(
        "PALMEIRAS X SANTA FE | MELHORES MOMENTOS | CONMEBOL LIBERTADORES FEMININA 2026",
      ),
    ).toBe("excluded");
    expect(
      classifyTitle(
        "CORINTHIANS X CARACAS FC | MELHORES MOMENTOS | CONMEBOL LIBERTADORES FEMENINA 2026",
      ),
    ).toBe("excluded");
    expect(
      classifyTitle(
        "STEIN CASCAVEL TRICAMPEÃO: O FILME DAS CAMPEÃS DA CONMEBOL LIBERTADORES DE FUTSAL FEMININO",
      ),
    ).toBe("excluded");
  });
});

describe("classifyTitle", () => {
  it("is highlight for a highlight word in any language", () => {
    expect(classifyTitle("Resumo | Osasuna 1-0 Malaga | LALIGA 26/27")).toBe("highlight");
    expect(classifyTitle("CA OSASUNA 1 - 0 MÁLAGA CF | RESUMEN LALIGA EA SPORTS")).toBe(
      "highlight",
    );
    expect(classifyTitle("UNION BERLIN - RB LEIPZIG | Highlights | Matchday 10")).toBe("highlight");
    expect(classifyTitle("Résumé 11ème journée | Ligue 1 McDonald's 26/27")).toBe("highlight");
    expect(classifyTitle("Bayern - Köln Zusammenfassung")).toBe("highlight");
  });

  it("is excluded for a goal, interview or preview clip", () => {
    expect(classifyTitle("Golo de Grimaldo | Getafe 0-3 Atl Madrid | LALIGA 26/27")).toBe(
      "excluded",
    );
    expect(classifyTitle("Torreense 1-3 Benfica: Flash Interview Marco Silva")).toBe("excluded");
    expect(classifyTitle("Match preview: Getafe v Atletico")).toBe("excluded");
  });

  it("a highlight word wins over an excluded word", () => {
    expect(classifyTitle("Resumo e golos | Getafe 0-3 Atl Madrid")).toBe("highlight");
  });

  it("is plain when neither kind of word is there, and matches whole words only", () => {
    expect(classifyTitle("OGC NICE - PARIS SAINT-GERMAIN (2-3) | Week 11")).toBe("plain");
    expect(classifyTitle("Golden Goal of the Season")).toBe("excluded");
    expect(classifyTitle("Golden Boy ceremony")).toBe("plain");
  });

  it("isHighlightTitle is true only for the highlight class", () => {
    expect(isHighlightTitle("Resumo | A 1-0 B")).toBe(true);
    expect(isHighlightTitle("Golo de X | A 1-0 B")).toBe(false);
    expect(isHighlightTitle("A - B (1-0)")).toBe(false);
  });
});

describe("applyHighlights on the recorded feeds", () => {
  const videos = fixtureVideos();
  const result = applyHighlights(fixtureMatches, allTeams, input(videos));

  it("matches every game, keeping the matches in their order", () => {
    expect(result.matches.map((m) => m.id)).toEqual(fixtureMatches.map((m) => m.id));
    expect(result.report.finished).toBe(fixtureMatches.length);
    expect(result.report.matched).toBe(
      result.matches.filter((m) => m.highlight !== undefined).length,
    );
    expect(result.report.matched).toBe(fixtureMatches.length);
  });

  it("Getafe v Atlético: DAZN's 'Atl Madrid' is an alias, so DAZN Portugal's resumo wins", () => {
    const highlight = byId(result.matches, "m-gea").highlight;
    const dazn = videos.find((v) => v.title === "Resumo | Getafe 0-3 Atl Madrid | LALIGA 26/27");
    expect(dazn).toBeDefined();
    expect(highlight?.channel).toBe("DAZN Portugal");
    expect(highlight?.url).toBe(`https://www.youtube.com/watch?v=${dazn?.id}`);
  });

  it("no longer reports the DAZN resumo once the alias places it", () => {
    expect(result.report.unmatchedTitles).not.toContain(
      "DAZN Portugal: Resumo | Getafe 0-3 Atl Madrid | LALIGA 26/27",
    );
  });

  it("the single-goal clips are never used, nor reported", () => {
    const goalClips = videos.filter((v) => classifyTitle(v.title) === "excluded");
    expect(goalClips.length).toBeGreaterThan(0);
    for (const clip of goalClips) {
      expect(result.report.unmatchedTitles).not.toContain(`${clip.channel}: ${clip.title}`);
      for (const m of result.matches) expect(m.highlight?.title).not.toBe(clip.title);
    }
  });

  it("Osasuna v Málaga: DAZN and LaLiga both fit, config order gives DAZN", () => {
    const channelOrder = config.channels.map((c) => c.name);
    expect(channelOrder.indexOf("DAZN Portugal")).toBeLessThan(channelOrder.indexOf("LaLiga"));
    expect(byId(result.matches, "m-osm").highlight?.channel).toBe("DAZN Portugal");
  });

  it("Nice v PSG: a plain Ligue 1 title matches, and the generic Résumé does not", () => {
    const highlight = byId(result.matches, "m-nps").highlight;
    expect(highlight?.title).toMatch(/^OGC NICE - PARIS SAINT-GERMAIN \(2-3\)/);
    expect(highlight?.channel).toBe("Ligue 1");
    expect(classifyTitle("Résumé 11ème journée | Ligue 1 McDonald's 26/27")).toBe("highlight");
    expect(result.report.unmatchedTitles).toContain(
      "Ligue 1: Résumé 11ème journée | Ligue 1 McDonald's 26/27",
    );
  });

  it("Union Berlin v RB Leipzig: the short name matches the Bundesliga title", () => {
    const highlight = byId(result.matches, "m-ulz").highlight;
    expect(highlight?.channel).toBe("Bundesliga");
    expect(highlight?.title).toContain("UNION BERLIN - RB LEIPZIG");
  });

  it("does not report a video that was used", () => {
    for (const m of result.matches) {
      expect(result.report.unmatchedTitles).not.toContain(
        `${m.highlight?.channel}: ${m.highlight?.title}`,
      );
    }
  });

  it("does not change its input", () => {
    expect(fixtureMatches.every((m) => m.highlight === undefined)).toBe(true);
  });
});

describe("applyHighlights, scenarios", () => {
  const dazn = "DAZN Portugal";
  const resumo = "Resumo | Getafe 0-3 Atletico Madrid";
  const kickoff = Date.parse(getafeAtletico.kickoffUtc);
  const maxMs = config.max_hours_after_kickoff * HOUR_MS;

  function highlightOf(videos: StoredVideo[], m: Match = getafeAtletico, extra = {}) {
    const out = applyHighlights([m], allTeams, input(videos, extra));
    return { highlight: out.matches[0]?.highlight, report: out.report, out };
  }

  it("takes a video published exactly at kickoff and exactly at the end of the window", () => {
    expect(highlightOf([vid("aaaaaaaaaaa", resumo, iso(kickoff), dazn)]).highlight).toBeDefined();
    expect(
      highlightOf([vid("aaaaaaaaaaa", resumo, iso(kickoff + maxMs), dazn)]).highlight,
    ).toBeDefined();
  });

  it("ignores a video before kickoff or after the window", () => {
    expect(
      highlightOf([vid("aaaaaaaaaaa", resumo, iso(kickoff - 1000), dazn)]).highlight,
    ).toBeUndefined();
    expect(
      highlightOf([vid("aaaaaaaaaaa", resumo, iso(kickoff + maxMs + 1000), dazn)]).highlight,
    ).toBeUndefined();
  });

  it("uses the maxHours it is given", () => {
    const published = iso(kickoff + 2 * HOUR_MS);
    const video = vid("aaaaaaaaaaa", resumo, published, dazn);
    expect(highlightOf([video], getafeAtletico, { maxHours: 1 }).highlight).toBeUndefined();
    expect(highlightOf([video], getafeAtletico, { maxHours: 3 }).highlight).toBeDefined();
  });

  it("a highlight-class title beats a plain one, even from a later channel", () => {
    const sportTv = "Sport TV";
    const ligue1 = "Ligue 1";
    const order = config.channels.map((c) => c.name);
    expect(order.indexOf(sportTv)).toBeLessThan(order.indexOf(ligue1));
    const published = iso(Date.parse(nicePsg.kickoffUtc) + HOUR_MS);
    // Sport TV is not flagged in config, so flag it here to let its plain title compete.
    const channels = config.channels.map((c) =>
      c.name === sportTv ? { ...c, plain_titles: true } : c,
    );
    const out = highlightOf(
      [
        vid("plainplain1", "Nice - Paris Saint-Germain (2-3)", published, sportTv),
        vid("highlight11", "Nice - Paris Saint-Germain | Résumé", published, ligue1),
      ],
      nicePsg,
      { channels },
    );
    expect(out.highlight?.channel).toBe(ligue1);
  });

  describe("plain titles", () => {
    const beIN = "beIN SPORTS Türkiye";
    const koreografi =
      "Maç Öncesi Muhteşem Koreografi | Beşiktaş - Galatasaray | Trendyol Süper Lig";
    const besiktas = team("besiktas", "Beşiktaş");
    const galatasaray = team("galatasaray", "Galatasaray");
    const derby = match("m-bgs", "super-lig", besiktas, galatasaray, "2026-11-28T17:00:00Z");
    const published = iso(Date.parse(derby.kickoffUtc) + 2 * HOUR_MS);

    it("a plain title from a channel without plain_titles gets no highlight", () => {
      expect(classifyTitle(koreografi)).toBe("plain");
      expect(config.channels.find((c) => c.name === beIN)?.plain_titles).toBe(false);
      const out = applyHighlights(
        [derby],
        [besiktas, galatasaray],
        input([vid("choreo11111", koreografi, published, beIN)]),
      );
      expect(out.matches[0]?.highlight).toBeUndefined();
    });

    it("the same plain title from a channel with plain_titles still matches", () => {
      const channels = config.channels.map((c) =>
        c.name === beIN ? { ...c, plain_titles: true } : c,
      );
      const out = applyHighlights(
        [derby],
        [besiktas, galatasaray],
        input([vid("choreo11111", koreografi, published, beIN)], { channels }),
      );
      expect(out.matches[0]?.highlight?.channel).toBe(beIN);
    });

    it("only Ligue 1 is flagged in config", () => {
      const flagged = config.channels.filter((c) => c.plain_titles).map((c) => c.name);
      expect(flagged).toEqual(["Ligue 1"]);
    });
  });

  it("among equal classes the channel's place in config breaks the tie", () => {
    const sportTv = "Sport TV";
    const ligue1 = "Ligue 1";
    const published = iso(Date.parse(nicePsg.kickoffUtc) + HOUR_MS);
    const videos = [
      vid("ligueligue1", "Nice - Paris Saint-Germain | Résumé", published, ligue1),
      vid("sporttvsptv", "Resumo: Nice 2-3 Paris Saint-Germain", published, sportTv),
    ];
    expect(highlightOf(videos, nicePsg).highlight?.channel).toBe(sportTv);
    const reversed = [...config.channels].reverse();
    expect(highlightOf(videos, nicePsg, { channels: reversed }).highlight?.channel).toBe(ligue1);
  });

  it("uses a video that fits two finished matches for neither", () => {
    const rematch = match("m-atg", "la-liga", atletico, getafe, iso(kickoff - 24 * HOUR_MS));
    const shared = vid("aaaaaaaaaaa", resumo, iso(kickoff + HOUR_MS), dazn);
    const out = applyHighlights([getafeAtletico, rematch], allTeams, input([shared]));
    expect(out.matches.every((m) => m.highlight === undefined)).toBe(true);
    expect(out.report.matched).toBe(0);
    expect(out.report.finished).toBe(2);
    expect(out.report.unmatchedTitles).toEqual([`${dazn}: ${resumo}`]);
  });

  it("a second, unambiguous video still serves a match whose first one is shared", () => {
    const rematch = match("m-atg", "la-liga", atletico, getafe, iso(kickoff - 24 * HOUR_MS));
    const shared = vid("aaaaaaaaaaa", resumo, iso(kickoff + HOUR_MS), dazn);
    // Published before the home-side game of the first match even starts: fits only the rematch.
    const own = vid("bbbbbbbbbbb", "RESUMEN Getafe Atlético", iso(kickoff - HOUR_MS), "LaLiga");
    const out = applyHighlights([getafeAtletico, rematch], allTeams, input([shared, own]));
    expect(byId(out.matches, "m-gea").highlight).toBeUndefined();
    expect(byId(out.matches, "m-atg").highlight?.title).toBe("RESUMEN Getafe Atlético");
  });

  describe("overrides", () => {
    it("pins a stored video, with its title and channel, over a would-be automatic match", () => {
      const auto = vid("aaaaaaaaaaa", resumo, iso(kickoff + HOUR_MS), dazn);
      const pinned = vid(
        "ppppppppppp",
        "Resumo | Getafe 0-3 Barcelona",
        iso(kickoff + HOUR_MS),
        dazn,
      );
      const out = highlightOf([auto, pinned], getafeAtletico, {
        overrides: { [getafeAtletico.id]: "ppppppppppp" },
      });
      expect(out.highlight).toEqual({
        url: "https://www.youtube.com/watch?v=ppppppppppp",
        title: pinned.title,
        channel: dazn,
      });
      expect(out.report.matched).toBe(1);
    });

    it("falls back to the team names and YouTube when the video is not in the store", () => {
      const out = highlightOf([], getafeAtletico, {
        overrides: { [getafeAtletico.id]: "ppppppppppp" },
      });
      expect(out.highlight).toEqual({
        url: "https://www.youtube.com/watch?v=ppppppppppp",
        title: "Getafe - Atlético Madrid",
        channel: "YouTube",
      });
      expect(out.report.matched).toBe(1);
    });

    it("applies outside the time window and replaces an old highlight", () => {
      const late = vid("ppppppppppp", "Whatever", iso(kickoff + maxMs + 1000), "Nobody TV");
      const out = highlightOf([late], getafeAtletico, {
        overrides: { [getafeAtletico.id]: "ppppppppppp" },
      });
      expect(out.highlight?.url).toBe("https://www.youtube.com/watch?v=ppppppppppp");
    });

    it("keeps an overridden video from another match and from unmatchedTitles", () => {
      const rematch = match("m-atg", "la-liga", atletico, getafe, iso(kickoff - 24 * HOUR_MS));
      const shared = vid("aaaaaaaaaaa", resumo, iso(kickoff + HOUR_MS), dazn);
      const out = applyHighlights(
        [getafeAtletico, rematch],
        allTeams,
        input([shared], { overrides: { "m-xyz": "aaaaaaaaaaa" } }),
      );
      expect(out.matches.every((m) => m.highlight === undefined)).toBe(true);
      expect(out.report.unmatchedTitles).toEqual([]);
    });
  });

  it("gives nothing to a match that is not finished", () => {
    for (const status of ["SCHEDULED", "LIVE", "POSTPONED", "CANCELLED"] as const) {
      const unfinished = { ...getafeAtletico, status };
      const out = highlightOf(
        [vid("aaaaaaaaaaa", resumo, iso(kickoff + HOUR_MS), dazn)],
        unfinished,
      );
      expect(out.highlight).toBeUndefined();
      expect(out.report.finished).toBe(0);
    }
  });

  it("removes an old highlight when no video matches now", () => {
    const stale: Match = {
      ...getafeAtletico,
      highlight: {
        url: "https://www.youtube.com/watch?v=zzzzzzzzzzz",
        title: "old",
        channel: dazn,
      },
    };
    const out = highlightOf([], stale);
    expect(out.highlight).toBeUndefined();
    expect("highlight" in (out.out.matches[0] ?? {})).toBe(false);
  });

  it("replaces an old highlight with the new match", () => {
    const stale: Match = {
      ...getafeAtletico,
      highlight: {
        url: "https://www.youtube.com/watch?v=zzzzzzzzzzz",
        title: "old",
        channel: dazn,
      },
    };
    const out = highlightOf([vid("aaaaaaaaaaa", resumo, iso(kickoff + HOUR_MS), dazn)], stale);
    expect(out.highlight).toEqual({
      url: "https://www.youtube.com/watch?v=aaaaaaaaaaa",
      title: resumo,
      channel: dazn,
    });
  });

  it("ignores a channel that does not cover the competition", () => {
    const covering = config.channels.filter((c) => c.competitions.includes("la-liga"));
    const other = config.channels.find((c) => !c.competitions.includes("la-liga"));
    expect(covering.length).toBeGreaterThan(0);
    if (other === undefined) throw new Error("every channel covers la-liga");
    const out = highlightOf([vid("aaaaaaaaaaa", resumo, iso(kickoff + HOUR_MS), other.name)]);
    expect(out.highlight).toBeUndefined();
  });

  it("ignores a video from a channel that is not in the config", () => {
    const out = highlightOf([vid("aaaaaaaaaaa", resumo, iso(kickoff + HOUR_MS), "Nobody TV")]);
    expect(out.highlight).toBeUndefined();
  });

  it("does not count a finished match of a competition no channel covers", () => {
    const covered = new Set(config.channels.flatMap((c) => c.competitions));
    const uncovered = "no-such-league";
    expect(covered.has(uncovered)).toBe(false);
    const other = match("m-x", uncovered, getafe, atletico, getafeAtletico.kickoffUtc);
    const out = applyHighlights([other, getafeAtletico], allTeams, input([]));
    expect(out.report.finished).toBe(1);
  });

  it("needs both teams in the title", () => {
    const onlyOne = vid(
      "aaaaaaaaaaa",
      "Resumo | Getafe 0-3 Valencia",
      iso(kickoff + HOUR_MS),
      dazn,
    );
    expect(highlightOf([onlyOne]).highlight).toBeUndefined();
  });

  it("with no finished match there is nothing to report", () => {
    const out = applyHighlights(
      [],
      allTeams,
      input([vid("aaaaaaaaaaa", resumo, iso(kickoff), dazn)]),
    );
    expect(out.report).toEqual({ matched: 0, finished: 0, unmatchedTitles: [] });
  });

  describe("whole words", () => {
    const porto = team("fc-porto", "FC Porto", "Porto");
    const benfica = team("benfica", "Benfica");
    const ligaGame = match("m-pb", "liga-portugal", porto, benfica, "2026-11-22T20:00:00Z");
    const ligaKickoff = Date.parse(ligaGame.kickoffUtc);
    const sportTv = "Sport TV";

    function ligaHighlight(title: string, aliasesIn: Record<string, string[]> = {}, m = ligaGame) {
      const out = applyHighlights(
        [m],
        [porto, benfica],
        input([vid("aaaaaaaaaaa", title, iso(ligaKickoff + HOUR_MS), sportTv)], {
          aliases: aliasesIn,
        }),
      );
      return out.matches[0]?.highlight;
    }

    it("Porto does not match inside Portimonense", () => {
      expect(ligaHighlight("Resumo: Portimonense 1-0 Benfica")).toBeUndefined();
    });

    it("control: Porto matches as a word", () => {
      expect(ligaHighlight("Resumo: Porto 1-0 Benfica")?.channel).toBe(sportTv);
      expect(ligaHighlight("Resumo: FC Porto 1-0 Benfica")?.channel).toBe(sportTv);
    });

    it("ignores names under 3 characters, and takes a 3-character alias", () => {
      const ab = team("ab", "Ab");
      const game = match("m-ab", "liga-portugal", ab, benfica, ligaGame.kickoffUtc);
      const run = (title: string, aliasesIn: Record<string, string[]>) => {
        const out = applyHighlights(
          [game],
          [ab, benfica],
          input([vid("aaaaaaaaaaa", title, iso(ligaKickoff + HOUR_MS), sportTv)], {
            aliases: aliasesIn,
          }),
        );
        return out.matches[0]?.highlight;
      };
      expect(run("Resumo: Ab 1-0 Benfica", { ab: ["Ab"] })).toBeUndefined();
      expect(run("Resumo: Abc 1-0 Benfica", { ab: ["Abc"] })?.channel).toBe(sportTv);
    });
  });
});

describe("looseText", () => {
  it("removes apostrophes first, folds ph/k/y and collapses doubled letters", () => {
    expect(looseText("Hapoel Be'er Sheva")).toBe("hapoel ber sheva");
    expect(looseText("Olympiakos")).toBe("olimpiacos");
    expect(looseText("Olympiacos")).toBe("olimpiacos");
    expect(looseText("Philadelphia")).toBe("filadelfia");
  });
});

describe("applyHighlights, second (loose) pass", () => {
  const dazn = "DAZN Portugal";
  const europa = "europa-league";
  const kickoffUtc = "2026-11-26T20:00:00Z";
  const published = iso(Date.parse(kickoffUtc) + 3 * HOUR_MS);

  // Real DAZN Portugal titles, with the ESPN names of the two clubs.
  const cases: { title: string; home: Team; away: Team }[] = [
    {
      title: "Resumo | Salzburg 1-0 Sparta | Europa League 26/27",
      home: team("rb-salzburg", "RB Salzburg"),
      away: team("sparta-praha", "Sparta Praha", "Sparta"),
    },
    {
      title: "Resumo | Levski 3-3 Lillestrom",
      home: team("levski-sofia", "Levski Sofia"),
      away: team("lillestrom", "Lillestrom"),
    },
    {
      title: "Resumo | Lech 2-1 Ferencvaros",
      home: team("lech-poznan", "Lech Poznan"),
      away: team("ferencvaros", "Ferencvaros"),
    },
    {
      title: "Resumo | Rennes 2-1 Din Zagreb",
      home: team("stade-rennais", "Stade Rennais", "Rennes"),
      away: team("dinamo-zagreb", "Dinamo Zagreb"),
    },
    {
      title: "Resumo | Celje 1-1 Olympiakos",
      home: team("nk-celje", "NK Celje"),
      away: team("olympiacos", "Olympiacos"),
    },
    {
      title: "Resumo | Beer Sheva 1-5 Juventus",
      home: team("hapoel-beer-sheva", "Hapoel Be'er Sheva", "Hapoel Be'er"),
      away: team("juventus", "Juventus"),
    },
    {
      title: "Resumo | Ararat 2-3 Nijmegen",
      home: team("ararat-armenia", "Ararat-Armenia"),
      away: team("nec-nijmegen", "NEC Nijmegen", "NEC"),
    },
    {
      title: "Resumo | SL Benfica 6-1 OFI",
      home: team("benfica", "Benfica"),
      away: team("ofi-crete", "OFI Crete"),
    },
  ];

  for (const c of cases) {
    it(`matches "${c.title}" in pass 2`, () => {
      const game = match("m-loose", europa, c.home, c.away, kickoffUtc);
      const video = vid("looselooseA", c.title, published, dazn);
      const out = applyHighlights([game], [c.home, c.away], input([video]));
      expect(out.matches[0]?.highlight?.title).toBe(c.title);
      expect(out.report.matched).toBe(1);
      expect(out.report.unmatchedTitles).toEqual([]);
    });
  }

  it("does not match with only an alias-less generic word or a number", () => {
    const real = team("real-madrid", "Real Madrid");
    const iberia = team("iberia-1999", "Iberia 1999");
    const game = match("m-gen", europa, real, iberia, kickoffUtc);
    const out = applyHighlights(
      [game],
      [real, iberia],
      input([
        vid("genericgen1", "Resumo | Real 2-0 Iberia", published, dazn),
        vid("genericgen2", "Resumo | Madrid 2-0 1999", published, dazn),
      ]),
    );
    expect(out.matches[0]?.highlight).toBeUndefined();
  });

  it("does not reuse a video that fit a match in pass 1", () => {
    const salzburg = team("rb-salzburg", "RB Salzburg");
    const sparta = team("sparta-praha", "Sparta Praha", "Sparta");
    const exact = match("m-exact", europa, salzburg, sparta, kickoffUtc);
    // A second finished match whose loose names ("Salzburg", "Sparta") the same title would also fit.
    const other = team("other-salzburg", "Salzburg Juniors");
    const rematch = match(
      "m-rematch",
      europa,
      other,
      sparta,
      iso(Date.parse(kickoffUtc) - HOUR_MS),
    );
    const strict = vid("strictstrict", "Resumo | RB Salzburg 1-0 Sparta Praha", published, dazn);
    const out = applyHighlights([exact, rematch], [salzburg, sparta, other], input([strict]));
    expect(byId(out.matches, "m-exact").highlight?.title).toBe(strict.title);
    expect(byId(out.matches, "m-rematch").highlight).toBeUndefined();
  });

  it("uses a pass-2 video that fits two matches for neither, and reports it", () => {
    const salzburg = team("rb-salzburg", "RB Salzburg");
    const sparta = team("sparta-praha", "Sparta Praha", "Sparta");
    const first = match("m-one", europa, salzburg, sparta, kickoffUtc);
    const second = match(
      "m-two",
      europa,
      sparta,
      salzburg,
      iso(Date.parse(kickoffUtc) - 24 * HOUR_MS),
    );
    const title = "Resumo | Salzburg 1-0 Sparta";
    const out = applyHighlights(
      [first, second],
      [salzburg, sparta],
      input([vid("ambiguousss", title, published, dazn)]),
    );
    expect(out.matches.every((m) => m.highlight === undefined)).toBe(true);
    expect(out.report.matched).toBe(0);
    expect(out.report.unmatchedTitles).toEqual([`${dazn}: ${title}`]);
  });
});
