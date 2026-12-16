/**
 * Applies everything that comes from config to a snapshot, without fetching: favourites
 * and follow, competition metadata, TV channels, highlight videos, and which competitions are still wanted.
 * Pure. Every ingest mode ends here, so config is applied in one place; `--local` is
 * this and nothing else.
 */
import { isContinentalFlag } from "../../src/lib/flags.js";
import type { Competition, Match, Phase, Snapshot, StandingRow, Team } from "../../src/model.js";
import type { CompetitionConfig } from "../lib/config.js";
import {
  ageGroupField,
  calendarField,
  cardField,
  defaultViewOf,
  espnLiveField,
  flagMarkField,
  hostIdField,
  hostOf,
  namePtField,
  occasionalField,
  qualifierField,
  roundThresholdsField,
  tiebreakField,
} from "./build.js";
import { applyHighlights, type HighlightReport, type HighlightsInput } from "./highlights.js";
import { referencedTeamIds } from "./merge.js";
import { applyTv, type TvConfig } from "./tv.js";

export type ConfigOptions = {
  /** Every competition in competitions.yaml, Tier N included. */
  competitions: CompetitionConfig[];
  favourites: string[];
  follow: string[];
  /** teams.yaml `national_favourites` / `national_follow`: added after favourites / follow, no duplicates. */
  nationalFavourites: string[];
  nationalFollow: string[];
  /** national-teams.yaml `flags`: team abbreviation (FIFA code) -> flag code. */
  nationalFlags: Record<string, string>;
  tv: TvConfig;
  /** teams.yaml `countries`: canonical slug → flag code; wins over the domestic league. */
  countries: Record<string, string>;
  /** teams.yaml `colours`: canonical slug → "#rrggbb"; wins over ESPN's colour. */
  colours: Record<string, string>;
  /** teams.yaml `name_fixes`: canonical slug → fixed short and/or full name. */
  nameFixes: Record<string, { short?: string | undefined; name?: string | undefined }>;
  /** teams.yaml `names_pt`: canonical slug → Portuguese name. */
  namesPt: Record<string, string>;
  /** The highlight store and its config; null (no readable store) leaves each match's highlight as it is. */
  highlights: HighlightsInput | null;
  /** `--local`: list the configured competitions the snapshot does not have. */
  reportMissing: boolean;
};

export type ConfigResult = {
  snapshot: Snapshot;
  /** Competition ids removed because config no longer ingests them. */
  dropped: string[];
  /** Configured ids the snapshot has no data for (only with reportMissing). */
  notInSnapshot: string[];
  /** Teams in a continental (UEFA or CONMEBOL) table or phase that ended with no country: add them to teams.yaml `countries`. */
  teamsWithoutCountry: string[];
  /** National teams (as "Name (CODE)") whose abbreviation is not in national-teams.yaml `flags`. */
  nationalWithoutFlag: string[];
  /** How highlight matching went; null when options.highlights was null. */
  highlightReport: HighlightReport | null;
};

/** The competition with config's fields refreshed; season, active, inProgress and rounds are data, so they stay. */
function withConfig(
  old: Competition,
  config: CompetitionConfig,
  host: CompetitionConfig | undefined,
): Competition {
  return {
    id: old.id,
    name: config.name,
    ...namePtField(config),
    tier: config.tier,
    type: config.type,
    season: old.season,
    active: old.active,
    ...(old.inProgress === undefined ? {} : { inProgress: old.inProgress }),
    code: config.code,
    ...(config.flag !== undefined ? { flag: config.flag } : {}),
    ...flagMarkField(config),
    ...ageGroupField(config),
    ...qualifierField(config),
    ...occasionalField(config),
    cutLines: config.cut_lines,
    ...tiebreakField(config),
    defaultView: defaultViewOf(config, host),
    ...roundThresholdsField(config),
    ...calendarField(config),
    ...cardField(config),
    ...(old.rounds === undefined ? {} : { rounds: old.rounds }),
    ...hostIdField(host),
    ...espnLiveField(config),
  };
}

/**
 * Each team with its country: the override if there is one, else the flag of the first
 * competition (in `competitions` order) where it has a standing row and that has a flag
 * other than a continental one ("eu", "eu-*", "conmebol", "world", "caf"...), else the flag of the first such
 * club competition where it plays a match (a lower-league side in a domestic cup), else none.
 * Teams are rebuilt, so a stale value goes.
 */
export function resolveCountries(
  teams: Team[],
  competitions: Competition[],
  standings: StandingRow[],
  overrides: Record<string, string>,
  matches: Match[] = [],
): Team[] {
  // Who plays in each competition, built once: teams × matches would be slow.
  const playersByCompetition = new Map<string, Set<string>>();
  for (const match of matches) {
    let players = playersByCompetition.get(match.competitionId);
    if (players === undefined) {
      players = new Set<string>();
      playersByCompetition.set(match.competitionId, players);
    }
    players.add(match.home.id);
    players.add(match.away.id);
  }
  return teams.map((team) => {
    const { country: _stale, ...rest } = team;
    const override = overrides[team.id];
    if (override !== undefined) return { ...rest, country: override };
    for (const competition of competitions) {
      const flag = competition.flag;
      if (flag === undefined || isContinentalFlag(flag)) continue;
      const inTable = standings.some(
        (row) => row.competitionId === competition.id && row.teamId === team.id,
      );
      if (inTable) return { ...rest, country: flag };
    }
    // National competitions' flags are regions (world, caf), never a club's country.
    for (const competition of competitions) {
      const flag = competition.flag;
      if (flag === undefined || isContinentalFlag(flag) || competition.tier === "N") continue;
      if (playersByCompetition.get(competition.id)?.has(team.id) === true) {
        return { ...rest, country: flag };
      }
    }
    return rest;
  });
}

/** Each team with its colour from the override map where there is one; the rest are untouched. */
export function applyColourOverrides(teams: Team[], overrides: Record<string, string>): Team[] {
  return teams.map((team) => {
    const override = overrides[team.id];
    return override === undefined ? team : { ...team, colour: override };
  });
}

/** Each team with its short and/or full name fixed where the map lists it; the rest are untouched. */
export function applyNameFixes(
  teams: Team[],
  fixes: Record<string, { short?: string | undefined; name?: string | undefined }>,
): Team[] {
  return teams.map((team) => {
    const fix = fixes[team.id];
    if (fix === undefined) return team;
    return {
      ...team,
      name: fix.name ?? team.name,
      shortName: fix.short ?? team.shortName,
    };
  });
}

/**
 * Each team with its Portuguese name from config. A stored `namePt` is dropped first, so a
 * line removed from config is gone on the next `--local` run.
 */
export function applyNamesPt(teams: Team[], namesPt: Record<string, string>): Team[] {
  return teams.map((team) => {
    const { namePt: _stale, ...rest } = team;
    const namePt = namesPt[team.id];
    return namePt === undefined ? rest : { ...rest, namePt };
  });
}

/** A match with its sides' full names taken from the teams (fixed names), looked up by id. */
function withTeamNames(match: Match, teams: Team[]): Match {
  const home = teams.find((team) => team.id === match.home.id);
  const away = teams.find((team) => team.id === match.away.id);
  return {
    ...match,
    home: home === undefined ? match.home : { ...match.home, name: home.name },
    away: away === undefined ? match.away : { ...match.away, name: away.name },
  };
}

/** Ids of the teams in a Tier N competition's standings, phases or matches. */
function nationalTeamIds(
  nationalCompetitionIds: Set<string>,
  standings: StandingRow[],
  phases: Phase[],
  matches: Match[],
): Set<string> {
  const ids = new Set<string>();
  for (const row of standings) {
    if (nationalCompetitionIds.has(row.competitionId)) ids.add(row.teamId);
  }
  const phaseMatches = phases
    .filter((phase) => nationalCompetitionIds.has(phase.competitionId))
    .flatMap((phase) => phase.matches);
  for (const match of [...phaseMatches, ...matches]) {
    if (!nationalCompetitionIds.has(match.competitionId)) continue;
    ids.add(match.home.id);
    ids.add(match.away.id);
  }
  return ids;
}

/**
 * Marks the teams of a Tier N competition `national`, with `country` from the flag map by
 * abbreviation; a team whose code is not in the map has no country and comes back in
 * `missing`. Teams are rebuilt, so a stale mark or country goes.
 */
export function markNationalTeams(
  teams: Team[],
  nationalIds: Set<string>,
  flags: Record<string, string>,
): { teams: Team[]; missing: string[] } {
  const missing: string[] = [];
  const marked = teams.map((team) => {
    const { national: _stale, ...rest } = team;
    if (!nationalIds.has(team.id)) return rest;
    const { country: _old, ...bare } = rest;
    const flag = flags[team.abbreviation];
    if (flag === undefined) {
      missing.push(`${team.name} (${team.abbreviation})`);
      return { ...bare, national: true };
    }
    return { ...bare, country: flag, national: true };
  });
  return { teams: marked, missing };
}

/** The items of `first` then those of `second` not already there. */
function unionInOrder(first: string[], second: string[]): string[] {
  return [...new Set([...first, ...second])];
}

/** Ids of the teams in a continental or world club competition's table or phases that have no country (national teams' competitions are skipped). */
function continentalTeamsWithoutCountry(
  teams: Team[],
  competitions: Competition[],
  standings: StandingRow[],
  phases: Phase[],
): string[] {
  const continentalIds = new Set(
    competitions.filter((c) => isContinentalFlag(c.flag) && c.tier !== "N").map((c) => c.id),
  );
  const inContinental = new Set(
    standings.filter((row) => continentalIds.has(row.competitionId)).map((row) => row.teamId),
  );
  for (const phase of phases) {
    if (!continentalIds.has(phase.competitionId)) continue;
    for (const match of phase.matches) {
      inContinental.add(match.home.id);
      inContinental.add(match.away.id);
    }
  }
  return teams.filter((t) => t.country === undefined && inContinental.has(t.id)).map((t) => t.id);
}

export function applyConfig(snapshot: Snapshot, options: ConfigOptions): ConfigResult {
  const wanted = options.competitions;
  const configById = new Map<string, CompetitionConfig>();
  for (const config of wanted) configById.set(config.id, config);

  const dropped: string[] = [];
  const kept: Competition[] = [];
  for (const competition of snapshot.competitions) {
    const config = configById.get(competition.id);
    if (config === undefined) dropped.push(competition.id);
    else kept.push(withConfig(competition, config, hostOf(config, options.competitions)));
  }
  // Config order is the dashboard's left-to-right order.
  const configOrder = wanted.map((c) => c.id);
  kept.sort((a, b) => configOrder.indexOf(a.id) - configOrder.indexOf(b.id));

  const isKept = (competitionId: string): boolean => !dropped.includes(competitionId);
  const standings = snapshot.standings.filter((row) => isKept(row.competitionId));
  const matches = snapshot.matches.filter((match) => isKept(match.competitionId));
  const phases = snapshot.phases.filter((phase) => isKept(phase.competitionId));
  const leaders = snapshot.leaders.filter((entry) => isKept(entry.competitionId));
  const sources = snapshot.sources.filter((source) => isKept(source.competitionId));
  // Results are only for a head-to-head league: a config change adds or drops them.
  const results = (snapshot.results ?? []).filter(
    (entry) => configById.get(entry.competitionId)?.tiebreak === "head-to-head",
  );

  // Teams only go when a competition does: nothing else changes who is mentioned.
  let teams = snapshot.teams;
  if (dropped.length > 0) {
    const referenced = referencedTeamIds(standings, matches, leaders, phases);
    teams = teams.filter((team) => referenced.has(team.id));
  }

  const allMatches = [...matches, ...phases.flatMap((phase) => phase.matches)];
  teams = resolveCountries(teams, kept, standings, options.countries, allMatches);
  teams = applyColourOverrides(teams, options.colours);
  // A national team's flag comes from national-teams.yaml, not from a table.
  const nationalCompetitionIds = new Set(kept.filter((c) => c.tier === "N").map((c) => c.id));
  const nationalIds = nationalTeamIds(nationalCompetitionIds, standings, phases, matches);
  const national = markNationalTeams(teams, nationalIds, options.nationalFlags);
  teams = national.teams;
  const teamsWithoutCountry = continentalTeamsWithoutCountry(
    teams.filter((team) => team.national !== true),
    kept,
    standings,
    phases,
  );

  const notInSnapshot = options.reportMissing
    ? wanted.filter((c) => !kept.some((k) => k.id === c.id)).map((c) => c.id)
    : [];

  // TV is resolved on every match, carried-over ones too, so a config edit shows next run.
  // Highlights likewise, from the store.
  const withTv = matches.map((match) =>
    applyTv(match, options.tv, nationalCompetitionIds.has(match.competitionId)),
  );
  let finalMatches = withTv;
  let highlightReport: HighlightReport | null = null;
  if (options.highlights !== null) {
    const applied = applyHighlights(withTv, teams, options.highlights);
    finalMatches = applied.matches;
    highlightReport = applied.report;
  }

  // Fixed names go on last: highlights match on the names ESPN gave (folded, so accents agree).
  teams = applyNamesPt(applyNameFixes(teams, options.nameFixes), options.namesPt);
  finalMatches = finalMatches.map((match) => withTeamNames(match, teams));
  const namedPhases = phases.map((phase) => ({
    ...phase,
    matches: phase.matches.map((match) => withTeamNames(match, teams)),
  }));

  return {
    snapshot: {
      ...snapshot,
      competitions: kept,
      teams,
      standings,
      matches: finalMatches,
      phases: namedPhases,
      leaders,
      results,
      sources,
      favourites: unionInOrder(options.favourites, options.nationalFavourites),
      follow: unionInOrder(options.follow, options.nationalFollow),
    },
    dropped,
    notInSnapshot,
    teamsWithoutCountry,
    nationalWithoutFlag: national.missing,
    highlightReport,
  };
}
