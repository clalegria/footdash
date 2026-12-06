/**
 * Applies everything that comes from config to a snapshot, without fetching: favourites
 * and follow, competition metadata, TV channels, highlight videos, and which competitions are still wanted.
 * Pure. Every ingest mode ends here, so config is applied in one place; `--local` is
 * this and nothing else.
 */
import { isContinentalFlag } from "../../src/lib/flags.js";
import type { Competition, Phase, Snapshot, StandingRow, Team } from "../../src/model.js";
import type { CompetitionConfig } from "../lib/config.js";
import {
  defaultViewOf,
  espnLiveField,
  flagMarkField,
  hostIdField,
  hostOf,
  roundInterestField,
  tiebreakField,
} from "./build.js";
import { applyHighlights, type HighlightReport, type HighlightsInput } from "./highlights.js";
import { referencedTeamIds } from "./merge.js";
import { applyTv, type TvConfig } from "./tv.js";

export type ConfigOptions = {
  /** Every competition in competitions.yaml; Tier N is not used. */
  competitions: CompetitionConfig[];
  favourites: string[];
  follow: string[];
  tv: TvConfig;
  /** teams.yaml `countries`: canonical slug → flag code; wins over the domestic league. */
  countries: Record<string, string>;
  /** teams.yaml `colours`: canonical slug → "#rrggbb"; wins over ESPN's colour. */
  colours: Record<string, string>;
  /** The highlight store and its config; null (no readable store) leaves each match's highlight as it is. */
  highlights: HighlightsInput | null;
  /** `--local`: list the configured competitions the snapshot does not have. */
  reportMissing: boolean;
};

export type ConfigResult = {
  snapshot: Snapshot;
  /** Competition ids removed because config no longer ingests them. */
  dropped: string[];
  /** Configured Tier A/B/C ids the snapshot has no data for (only with reportMissing). */
  notInSnapshot: string[];
  /** Teams in a continental (UEFA or CONMEBOL) table or phase that ended with no country: add them to teams.yaml `countries`. */
  teamsWithoutCountry: string[];
  /** How highlight matching went; null when options.highlights was null. */
  highlightReport: HighlightReport | null;
};

/** The competition with config's fields refreshed; season, active and rounds are data, so they stay. */
function withConfig(
  old: Competition,
  config: CompetitionConfig,
  host: CompetitionConfig | undefined,
): Competition {
  return {
    id: old.id,
    name: config.name,
    tier: config.tier,
    type: config.type,
    season: old.season,
    active: old.active,
    code: config.code,
    ...(config.flag !== undefined ? { flag: config.flag } : {}),
    ...flagMarkField(config),
    cutLines: config.cut_lines,
    ...tiebreakField(config),
    defaultView: defaultViewOf(config, host),
    ...roundInterestField(config),
    ...(old.rounds === undefined ? {} : { rounds: old.rounds }),
    ...hostIdField(host),
    ...espnLiveField(config),
  };
}

/**
 * Each team with its country: the override if there is one, else the flag of the first
 * competition (in `competitions` order) where it has a standing row and that has a flag
 * other than a continental one ("eu", "eu-*", "conmebol"), else none. Teams are rebuilt, so a stale value goes.
 */
export function resolveCountries(
  teams: Team[],
  competitions: Competition[],
  standings: StandingRow[],
  overrides: Record<string, string>,
): Team[] {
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

/** Ids of the teams in a continental (UEFA or CONMEBOL) competition's table or phases that have no country. */
function continentalTeamsWithoutCountry(
  teams: Team[],
  competitions: Competition[],
  standings: StandingRow[],
  phases: Phase[],
): string[] {
  const continentalIds = new Set(
    competitions.filter((c) => isContinentalFlag(c.flag)).map((c) => c.id),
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
  const wanted = options.competitions.filter((c) => c.tier !== "N");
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

  teams = resolveCountries(teams, kept, standings, options.countries);
  teams = applyColourOverrides(teams, options.colours);
  const teamsWithoutCountry = continentalTeamsWithoutCountry(teams, kept, standings, phases);

  const notInSnapshot = options.reportMissing
    ? wanted.filter((c) => !kept.some((k) => k.id === c.id)).map((c) => c.id)
    : [];

  // TV is resolved on every match, carried-over ones too, so a config edit shows next run.
  // Highlights likewise, from the store.
  const withTv = matches.map((match) => applyTv(match, options.tv));
  let finalMatches = withTv;
  let highlightReport: HighlightReport | null = null;
  if (options.highlights !== null) {
    const applied = applyHighlights(withTv, teams, options.highlights);
    finalMatches = applied.matches;
    highlightReport = applied.report;
  }

  return {
    snapshot: {
      ...snapshot,
      competitions: kept,
      teams,
      standings,
      matches: finalMatches,
      phases,
      leaders,
      results,
      sources,
      favourites: options.favourites,
      follow: options.follow,
    },
    dropped,
    notInSnapshot,
    teamsWithoutCountry,
    highlightReport,
  };
}
