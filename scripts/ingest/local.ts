/**
 * Applies everything that comes from config to a snapshot, without fetching: favourites
 * and follow, competition metadata, TV channels, and which competitions are still wanted.
 * Pure. Every ingest mode ends here, so config is applied in one place; `--local` is
 * this and nothing else.
 */
import type { Competition, Snapshot } from "../../src/model.js";
import type { CompetitionConfig } from "../lib/config.js";
import { defaultViewOf } from "./build.js";
import { referencedTeamIds } from "./merge.js";
import { applyTv, type TvConfig } from "./tv.js";

export type ConfigOptions = {
  /** Every competition in competitions.yaml; only Tier A and B are used. */
  competitions: CompetitionConfig[];
  favourites: string[];
  follow: string[];
  tv: TvConfig;
  /** `--local`: list the configured competitions the snapshot does not have. */
  reportMissing: boolean;
};

export type ConfigResult = {
  snapshot: Snapshot;
  /** Competition ids removed because config no longer ingests them. */
  dropped: string[];
  /** Configured Tier A/B ids the snapshot has no data for (only with reportMissing). */
  notInSnapshot: string[];
};

/** The competition with config's fields refreshed; season and active are data, so they stay. */
function withConfig(old: Competition, config: CompetitionConfig): Competition {
  return {
    id: old.id,
    name: config.name,
    tier: config.tier,
    type: config.type,
    season: old.season,
    active: old.active,
    code: config.code,
    ...(config.flag !== undefined ? { flag: config.flag } : {}),
    cutLines: config.cut_lines,
    defaultView: defaultViewOf(config),
  };
}

export function applyConfig(snapshot: Snapshot, options: ConfigOptions): ConfigResult {
  const wanted = options.competitions.filter((c) => c.tier === "A" || c.tier === "B");
  const configById = new Map<string, CompetitionConfig>();
  for (const config of wanted) configById.set(config.id, config);

  const dropped: string[] = [];
  const kept: Competition[] = [];
  for (const competition of snapshot.competitions) {
    const config = configById.get(competition.id);
    if (config === undefined) dropped.push(competition.id);
    else kept.push(withConfig(competition, config));
  }
  // Config order is the dashboard's left-to-right order.
  const configOrder = wanted.map((c) => c.id);
  kept.sort((a, b) => configOrder.indexOf(a.id) - configOrder.indexOf(b.id));

  const isKept = (competitionId: string): boolean => !dropped.includes(competitionId);
  const standings = snapshot.standings.filter((row) => isKept(row.competitionId));
  const matches = snapshot.matches.filter((match) => isKept(match.competitionId));
  const leaders = snapshot.leaders.filter((entry) => isKept(entry.competitionId));
  const sources = snapshot.sources.filter((source) => isKept(source.competitionId));

  // Teams only go when a competition does: nothing else changes who is mentioned.
  let teams = snapshot.teams;
  if (dropped.length > 0) {
    const referenced = referencedTeamIds(standings, matches, leaders);
    teams = teams.filter((team) => referenced.has(team.id));
  }

  const notInSnapshot = options.reportMissing
    ? wanted.filter((c) => !kept.some((k) => k.id === c.id)).map((c) => c.id)
    : [];

  return {
    snapshot: {
      ...snapshot,
      competitions: kept,
      teams,
      standings,
      // TV is resolved on every match, carried-over ones too, so a config edit shows next run.
      matches: matches.map((match) => applyTv(match, options.tv)),
      leaders,
      sources,
      favourites: options.favourites,
      follow: options.follow,
    },
    dropped,
    notInSnapshot,
  };
}
