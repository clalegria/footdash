import type { Competition, Snapshot, StandingRow, Team } from "../model.js";
import { isContinentalFlag } from "./flags.js";

/**
 * Which teams are "main" and "secondary", remembered between visits. Nothing stored means
 * the defaults from config/teams.yaml (snapshot.favourites / snapshot.follow) apply.
 */
const STORAGE_KEY = "footdash.teamTiers";

export type TeamTiers = { main: string[]; secondary: string[] };

/** A team's place in the choice; "none" is neither list. */
export type Tier = "main" | "secondary" | "none";

/** One heading on the settings page and the teams under it. */
export type TeamGroup = {
  /** Competition id, or "other" for the final group. */
  key: string;
  /** Absent for the "other" and national groups. */
  competition?: Competition;
  /** True for the senior national teams group. */
  national?: true;
  /** True for the youth national teams group, which comes last. */
  youth?: true;
  teams: Team[];
};

/** A youth national side: its id ends in -u and two digits (france-u23). Names change per language, ids do not. */
export function isYouthNational(team: Team): boolean {
  return team.national === true && /-u\d{2}$/.test(team.id);
}

function onlyStrings(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === "string");
}

/** Removes repeats and anything in `exclude`, keeping order. */
function unique(ids: string[], exclude: string[] = []): string[] {
  return ids.filter((id, i) => ids.indexOf(id) === i && !exclude.includes(id));
}

/** Reads the stored JSON; anything that is not {main, secondary} lists gives null. */
export function parseTeamTiers(raw: string | null): TeamTiers | null {
  if (raw === null) {
    return null;
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value === "object" && value !== null && !Array.isArray(value)) {
      const record = value as Record<string, unknown>;
      if (Array.isArray(record.main) && Array.isArray(record.secondary)) {
        const main = unique(onlyStrings(record.main));
        // A team in both lists is main.
        const secondary = unique(onlyStrings(record.secondary), main);
        return { main, secondary };
      }
    }
  } catch {
    // A broken value means nothing is stored.
  }
  return null;
}

/** The stored choice, or null for "use the snapshot defaults"; storage can throw, so it is wrapped. */
export function readTeamTiers(): TeamTiers | null {
  if (typeof localStorage === "undefined") {
    return null;
  }
  try {
    return parseTeamTiers(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

/** Remembers the choice. Failing to is not worth surfacing. */
export function saveTeamTiers(tiers: TeamTiers): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tiers));
  } catch {
    // Remembering is a convenience.
  }
}

/** Forgets the choice, so the defaults apply again. */
export function clearTeamTiers(): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to do.
  }
}

/** The stored choice if there is one, otherwise the snapshot's defaults. */
export function effectiveTiers(
  stored: TeamTiers | null,
  snapshot: Pick<Snapshot, "favourites" | "follow">,
): TeamTiers {
  if (stored !== null) {
    return stored;
  }
  const main = unique(snapshot.favourites);
  return { main, secondary: unique(snapshot.follow, main) };
}

/** Where a team stands in the choice. */
export function tierOf(tiers: TeamTiers, teamId: string): Tier {
  if (tiers.main.includes(teamId)) {
    return "main";
  }
  if (tiers.secondary.includes(teamId)) {
    return "secondary";
  }
  return "none";
}

/** A copy of the choice with one team moved to `tier`; it is never in both lists. */
export function setTier(tiers: TeamTiers, teamId: string, tier: Tier): TeamTiers {
  const main = tiers.main.filter((id) => id !== teamId);
  const secondary = tiers.secondary.filter((id) => id !== teamId);
  if (tier === "main") {
    main.push(teamId);
  } else if (tier === "secondary") {
    secondary.push(teamId);
  }
  return { main, secondary };
}

function byName(a: Team, b: Team): number {
  return a.name.localeCompare(b.name);
}

/**
 * Teams grouped by competition: each non-European league (any tier) in config order with
 * the teams in its standings, then the other clubs, then the senior national teams, then
 * the youth national teams. A team appears once, in the first group it fits. Empty groups
 * are left out.
 */
export function groupTeams(
  teams: Team[],
  competitions: Competition[],
  standings: StandingRow[],
): TeamGroup[] {
  const youth = teams.filter((team) => isYouthNational(team));
  const nationals = teams.filter((team) => team.national === true && !isYouthNational(team));
  const clubs = teams.filter((team) => team.national !== true);
  const byId = new Map(clubs.map((team) => [team.id, team]));
  const placed = new Set<string>();
  const groups: TeamGroup[] = [];
  for (const competition of competitions) {
    if (competition.type !== "league" || isContinentalFlag(competition.flag)) {
      continue;
    }
    const members: Team[] = [];
    for (const row of standings) {
      const team = byId.get(row.teamId);
      if (row.competitionId === competition.id && team !== undefined && !placed.has(team.id)) {
        placed.add(team.id);
        members.push(team);
      }
    }
    if (members.length > 0) {
      groups.push({ key: competition.id, competition, teams: members.sort(byName) });
    }
  }
  const rest = clubs.filter((team) => !placed.has(team.id)).sort(byName);
  if (rest.length > 0) {
    groups.push({ key: "other", teams: rest });
  }
  if (nationals.length > 0) {
    groups.push({ key: "national", national: true, teams: nationals.sort(byName) });
  }
  if (youth.length > 0) {
    groups.push({ key: "youth", youth: true, teams: youth.sort(byName) });
  }
  return groups;
}

/** Lower case with accents removed, so "atletico" matches "Atlético". */
export function normalizeText(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** One search result: the team and the competition of its group (absent for "other" and national). */
export type TeamMatch = { team: Team; competition?: Competition };

/**
 * Up to `limit` teams matching the search: names starting with it first, then names only
 * containing it; ties keep the groupTeams order. An empty search gives nothing.
 */
export function searchTeams(groups: TeamGroup[], search: string, limit: number): TeamMatch[] {
  const needle = normalizeText(search.trim());
  if (needle === "") {
    return [];
  }
  const starting: TeamMatch[] = [];
  const containing: TeamMatch[] = [];
  for (const group of groups) {
    for (const team of group.teams) {
      const name = normalizeText(team.name);
      const match: TeamMatch =
        group.competition === undefined ? { team } : { team, competition: group.competition };
      if (name.startsWith(needle)) {
        starting.push(match);
      } else if (name.includes(needle)) {
        containing.push(match);
      }
    }
  }
  return [...starting, ...containing].slice(0, limit);
}

/** The teams with these ids, sorted A-Z by name; ids with no team are skipped. */
export function pickedTeams(teams: Team[], ids: string[]): Team[] {
  const wanted = new Set(ids);
  return teams.filter((team) => wanted.has(team.id)).sort(byName);
}

function sameSet(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

/** Whether the picks differ from the snapshot's defaults; order does not matter. */
export function isCustomised(
  tiers: TeamTiers,
  snapshot: Pick<Snapshot, "favourites" | "follow">,
): boolean {
  const defaults = effectiveTiers(null, snapshot);
  return !sameSet(tiers.main, defaults.main) || !sameSet(tiers.secondary, defaults.secondary);
}
