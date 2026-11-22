/**
 * Turns validated ESPN JSON into the canonical model (src/model.ts). Pure: no
 * network, no clock. Every ESPN quirk lives in this folder (docs/sources.md).
 */
import type {
  CompetitionLeaders,
  Leader,
  Match,
  MatchStatus,
  Score,
  StandingRow,
  Team,
} from "../../../../src/model.js";
import { resolveTeamId, type TeamResolver, uniqueTeams } from "../../teamIdentity.js";
import type { Parsed } from "../../types.js";
import {
  describeZodError,
  type EspnEvent,
  type EspnTeam,
  scoreboardSchema,
  standingsSchema,
  statisticsSchema,
} from "./schemas.js";

/** How many goal scorers and assisters to keep per competition. */
export const LEADERS_TOP_N = 10;

export type ScoreboardData = {
  /** "2026-07-01T04:00:00Z" */
  seasonStartUtc: string;
  /** "2026-27" */
  season: string;
  matches: Match[];
  teams: Team[];
};

export type StandingsData = { rows: StandingRow[]; teams: Team[] };

export type LeadersData = { leaders: CompetitionLeaders; teams: Team[] };

/** ESPN writes "2026-11-01T15:30Z"; we store "2026-11-01T15:30:00Z". */
export function toUtcIso(espnDate: string): string | null {
  const time = Date.parse(espnDate);
  if (Number.isNaN(time)) return null;
  return new Date(time).toISOString().replace(".000Z", "Z");
}

/**
 * The short season label. The league's `season.type.abbreviation` is not reliable
 * ("League Phase" for the Champions League, "2026-27 LALIGA" for La Liga), so we
 * take the year part the display name starts with ("2026-27 Spanish LALIGA").
 */
export function seasonLabel(displayName: string, typeAbbreviation: string | undefined): string {
  const match = /^(\d{4}(?:-\d{2,4})?)/.exec(displayName);
  if (match?.[1] !== undefined) return match[1];
  return typeAbbreviation ?? displayName;
}

/**
 * ESPN's status.type has `name`, `state` (pre / in / post) and `completed`.
 * Names seen: STATUS_SCHEDULED, STATUS_FIRST_HALF / HALFTIME / SECOND_HALF (state
 * "in"), STATUS_FULL_TIME (post, completed), STATUS_SUSPENDED (post, NOT completed).
 * Returns null for a state we do not know, so the caller can fail loudly.
 */
export function mapStatus(name: string, state: string, completed: boolean): MatchStatus | null {
  if (name === "STATUS_POSTPONED" || name === "STATUS_SUSPENDED") return "POSTPONED";
  if (name === "STATUS_CANCELED" || name === "STATUS_ABANDONED") return "CANCELLED";
  if (state === "pre") return "SCHEDULED";
  if (state === "in") return "LIVE";
  if (state === "post") return completed ? "FINISHED" : "POSTPONED";
  return null;
}

function toTeam(espnTeam: EspnTeam, resolver: TeamResolver): Team {
  const name = espnTeam.displayName;
  const team: Team = {
    id: resolveTeamId(resolver, espnTeam.id, name),
    name,
    shortName: espnTeam.shortDisplayName ?? espnTeam.name ?? name,
    abbreviation: espnTeam.abbreviation ?? name.slice(0, 3).toUpperCase(),
    links: {},
  };
  const crestUrl = espnTeam.logo ?? espnTeam.logos?.[0]?.href;
  if (crestUrl !== undefined) team.crestUrl = crestUrl;
  return team;
}

/** A whole number from ESPN's score (a string, or a number for shoot-outs), or null. */
function parseGoals(value: string | number | undefined): number | null {
  if (value === undefined) return null;
  const goals = typeof value === "number" ? value : Number.parseInt(value, 10);
  return Number.isNaN(goals) ? null : goals;
}

function normalizeEvent(
  event: EspnEvent,
  competitionId: string,
  resolver: TeamResolver,
): Parsed<{ match: Match; teams: Team[] }> {
  const kickoffUtc = toUtcIso(event.date);
  if (kickoffUtc === null) {
    return { ok: false, error: `event ${event.id}: bad date "${event.date}"` };
  }

  const competitors = event.competitions[0]?.competitors ?? [];
  const home = competitors.find((c) => c.homeAway === "home");
  const away = competitors.find((c) => c.homeAway === "away");
  if (home === undefined || away === undefined) {
    return { ok: false, error: `event ${event.id}: no home or away team` };
  }

  const { name, state, completed } = event.status.type;
  const status = mapStatus(name, state, completed);
  if (status === null) {
    return { ok: false, error: `event ${event.id}: unknown status ${name} / ${state}` };
  }

  const homeTeam = toTeam(home.team, resolver);
  const awayTeam = toTeam(away.team, resolver);
  const match: Match = {
    id: `espn-${event.id}`,
    competitionId,
    kickoffUtc,
    status,
    home: { id: homeTeam.id, name: homeTeam.name },
    away: { id: awayTeam.id, name: awayTeam.name },
    importance: 0,
    source: "espn",
  };

  // The score is only real once the match has started.
  if (status === "LIVE" || status === "FINISHED") {
    const homeGoals = parseGoals(home.score);
    const awayGoals = parseGoals(away.score);
    if (homeGoals === null || awayGoals === null) {
      return { ok: false, error: `event ${event.id}: ${status} match without a score` };
    }
    const score: Score = { home: homeGoals, away: awayGoals };
    const homePens = parseGoals(home.shootoutScore);
    const awayPens = parseGoals(away.shootoutScore);
    if (homePens !== null && awayPens !== null) score.pens = { home: homePens, away: awayPens };
    match.score = score;
  }

  return { ok: true, data: { match, teams: [homeTeam, awayTeam] } };
}

/** One month of the scoreboard: its matches, the teams in them, and the season's start and label. */
export function normalizeScoreboard(
  json: unknown,
  competitionId: string,
  resolver: TeamResolver,
): Parsed<ScoreboardData> {
  const parsed = scoreboardSchema.safeParse(json);
  if (!parsed.success) {
    return { ok: false, error: `scoreboard: ${describeZodError(parsed.error)}` };
  }
  const league = parsed.data.leagues[0];
  if (league === undefined) return { ok: false, error: "scoreboard: no league" };
  const seasonStartUtc = toUtcIso(league.season.startDate);
  if (seasonStartUtc === null) {
    return { ok: false, error: `scoreboard: bad season start "${league.season.startDate}"` };
  }

  const matches: Match[] = [];
  const teams: Team[] = [];
  for (const event of parsed.data.events) {
    const result = normalizeEvent(event, competitionId, resolver);
    if (!result.ok) return { ok: false, error: `scoreboard: ${result.error}` };
    matches.push(result.data.match);
    teams.push(...result.data.teams);
  }

  return {
    ok: true,
    data: {
      seasonStartUtc,
      season: seasonLabel(league.season.displayName, league.season.type?.abbreviation),
      matches,
      teams: uniqueTeams(teams),
    },
  };
}

/**
 * The league table. Stat names: gamesPlayed, wins, ties, losses, pointsFor,
 * pointsAgainst, pointDifferential, points, rank. `form` stays empty: it is
 * computed from matches later, never taken from ESPN.
 */
export function normalizeStandings(
  json: unknown,
  competitionId: string,
  resolver: TeamResolver,
): Parsed<StandingsData> {
  const parsed = standingsSchema.safeParse(json);
  if (!parsed.success) {
    return { ok: false, error: `standings: ${describeZodError(parsed.error)}` };
  }

  const rows: StandingRow[] = [];
  const teams: Team[] = [];
  // A single table (a league, or the Champions League phase) has no group name.
  const hasGroups = parsed.data.children.length > 1;

  for (const child of parsed.data.children) {
    for (const [index, entry] of child.standings.entries.entries()) {
      const stat = (statName: string): number | null => {
        const found = entry.stats.find((s) => s.name === statName);
        return found?.value ?? null;
      };
      const played = stat("gamesPlayed");
      const won = stat("wins");
      const drawn = stat("ties");
      const lost = stat("losses");
      const gf = stat("pointsFor");
      const ga = stat("pointsAgainst");
      const gd = stat("pointDifferential");
      const points = stat("points");
      if (
        played === null ||
        won === null ||
        drawn === null ||
        lost === null ||
        gf === null ||
        ga === null ||
        gd === null ||
        points === null
      ) {
        return {
          ok: false,
          error: `standings: ${entry.team.displayName} is missing a stat we need`,
        };
      }

      const team = toTeam(entry.team, resolver);
      teams.push(team);
      const row: StandingRow = {
        competitionId,
        position: stat("rank") ?? index + 1,
        teamId: team.id,
        played,
        won,
        drawn,
        lost,
        gf,
        ga,
        gd,
        points,
        form: [],
      };
      if (hasGroups) row.group = child.name;
      rows.push(row);
    }
  }

  rows.sort((a, b) => (a.group ?? "").localeCompare(b.group ?? "") || a.position - b.position);
  return { ok: true, data: { rows, teams: uniqueTeams(teams) } };
}

/**
 * Top scorers and assisters. The stats are named "goalsLeaders" and
 * "assistsLeaders"; the player's team sits on `athlete.team`.
 */
export function normalizeLeaders(
  json: unknown,
  competitionId: string,
  resolver: TeamResolver,
  topN: number = LEADERS_TOP_N,
): Parsed<LeadersData> {
  const parsed = statisticsSchema.safeParse(json);
  if (!parsed.success) {
    return { ok: false, error: `statistics: ${describeZodError(parsed.error)}` };
  }

  const teams: Team[] = [];
  const read = (statName: string): Leader[] | null => {
    const stat = parsed.data.stats.find((s) => s.name === statName);
    if (stat === undefined) return null;
    return stat.leaders.slice(0, topN).map((entry) => {
      const team = toTeam(entry.athlete.team, resolver);
      teams.push(team);
      return { playerName: entry.athlete.displayName, teamId: team.id, value: entry.value };
    });
  };

  const goals = read("goalsLeaders");
  const assists = read("assistsLeaders");
  if (goals === null || assists === null) {
    return { ok: false, error: "statistics: goalsLeaders or assistsLeaders is missing" };
  }
  return {
    ok: true,
    data: { leaders: { competitionId, goals, assists }, teams: uniqueTeams(teams) },
  };
}
