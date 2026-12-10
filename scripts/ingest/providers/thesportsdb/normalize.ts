/**
 * Turns validated TheSportsDB JSON into the canonical model (src/model.ts). Pure: no
 * network, no clock. Every TheSportsDB quirk lives in this folder (docs/sources.md):
 * the free tier labels no rounds (`intRound` is always "0"), caps a season at 15 events and
 * gives no shoot-out score, so rounds come from config's `round_sizes` and the order of kick-off.
 */
import { SHARED_ROUNDS } from "../../../../src/lib/roundTiers.js";
import type { Match, MatchStatus, Phase, Score, Team } from "../../../../src/model.js";
import type { TeamsFile } from "../../../lib/config.js";
import { type NamedTeam, resolveTeamByName, uniqueTeams } from "../../teamIdentity.js";
import type { Parsed, ProviderCompetition } from "../../types.js";
import { leagueSchema, seasonEventsSchema, type TsdbEvent } from "./schemas.js";

/** The free tier returns at most this many events for a season. */
export const FREE_TIER_EVENT_CAP = 15;

/** What the events of one competition need to become matches. */
export type SeasonInput = {
  competitionId: string;
  /** Config's `round_sizes`: round id -> number of matches, in kick-off order. */
  roundSizes: Record<string, number>;
  /** config/teams.yaml teams, to match names to slugs. */
  teams: TeamsFile["teams"];
  /** The previous snapshot's teams: a name matching one of them keeps its record. */
  known: Team[];
};

/** The events as a canonical competition, plus one line per team name that could not be matched. */
export type SeasonResult = { competition: ProviderCompetition; notes: string[] };

type Issue = { path: PropertyKey[]; message: string };

function describeIssues(error: { issues: Issue[] }): string {
  return error.issues
    .slice(0, 3)
    .map((issue) => `${issue.path.map(String).join(".") || "(root)"}: ${issue.message}`)
    .join("; ");
}

/** "2026-2027" -> "2026-27"; anything else ("2026") as given. */
export function seasonLabel(raw: string): string {
  const match = /^(\d{4})-(\d{4})$/.exec(raw);
  if (match?.[1] === undefined || match[2] === undefined) return raw;
  return `${match[1]}-${match[2].slice(2)}`;
}

/** `lookupleague.php`: the league's current season, as TheSportsDB writes it ("2026-2027"). */
export function normalizeLeague(json: unknown): Parsed<string> {
  const parsed = leagueSchema.safeParse(json);
  if (!parsed.success) return { ok: false, error: `lookupleague: ${describeIssues(parsed.error)}` };
  return { ok: true, data: parsed.data.leagues[0]?.strCurrentSeason ?? "" };
}

/**
 * TheSportsDB's `strStatus`: FT / AET / PEN / AP (finished), NS / TBD (not started),
 * PST (postponed), CANC / ABD, and 1H, HT, 2H, ET, BT, P, LIVE, INT (in play).
 * `strPostponed` "yes" wins. Returns null for a status we do not know, so the caller fails loudly.
 */
export function mapStatus(
  status: string | null | undefined,
  postponed: string | null | undefined,
): MatchStatus | null {
  if (postponed?.trim().toLowerCase() === "yes") return "POSTPONED";
  const code = (status ?? "").trim().toUpperCase();
  if (["FT", "AET", "PEN", "AP", "MATCH FINISHED"].includes(code)) return "FINISHED";
  if (["NS", "TBD", "NOT STARTED"].includes(code)) return "SCHEDULED";
  if (["PST", "MATCH POSTPONED"].includes(code)) return "POSTPONED";
  if (["CANC", "ABD", "MATCH CANCELLED", "MATCH ABANDONED"].includes(code)) return "CANCELLED";
  if (["1H", "HT", "2H", "ET", "BT", "P", "LIVE", "INT"].includes(code)) return "LIVE";
  return null;
}

/**
 * "2026-01-10T20:00:00" (UTC, no zone) -> "2026-01-10T20:00:00Z", the format ESPN's
 * normalize writes; the date and time fields stand in when there is no timestamp.
 */
export function kickoffOf(event: TsdbEvent): string | null {
  let text: string | null = null;
  const stamp = event.strTimestamp;
  const date = event.dateEvent;
  if (stamp !== undefined && stamp !== null && stamp !== "") {
    text = /(Z|[+-]\d{2}:\d{2})$/.test(stamp) ? stamp : `${stamp}Z`;
  } else if (date !== undefined && date !== null && date !== "") {
    const time = event.strTime === undefined || event.strTime === null ? "" : event.strTime;
    text = `${date}T${time === "" ? "00:00:00" : time}Z`;
  }
  if (text === null) return null;
  const parsed = Date.parse(text);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString().replace(".000Z", "Z");
}

/** A whole number from a score string, or null. */
function parseGoals(value: string | null | undefined): number | null {
  if (value === undefined || value === null || value.trim() === "") return null;
  const goals = Number.parseInt(value, 10);
  return Number.isNaN(goals) ? null : goals;
}

/** The round's name as ESPN writes it ("Quarterfinals"); an id ESPN has no name for stays as it is. */
function roundName(roundId: string): string {
  return SHARED_ROUNDS.find((round) => round.id === roundId)?.name ?? roundId;
}

/** An event with its kickoff and status worked out, before its round is known. */
type Draft = { event: TsdbEvent; kickoffUtc: string; status: MatchStatus };

/** Oldest first; the event id breaks a tie so the order (and so the rounds) is stable. */
function compareDrafts(a: Draft, b: Draft): number {
  if (a.kickoffUtc !== b.kickoffUtc) return a.kickoffUtc.localeCompare(b.kickoffUtc);
  const idA = a.event.idEvent;
  const idB = b.event.idEvent;
  return idA.length !== idB.length ? idA.length - idB.length : idA.localeCompare(idB);
}

/** A match with its score and the index of its round in `round_sizes`, before tie winners are set. */
type Built = { match: Match; score: Score | null; roundIndex: number };

/**
 * `eventsseason.php` as a cup: the events sorted by kick-off and dealt into the rounds of
 * `roundSizes` in order (the first N1 are round 1, the next N2 round 2, ...). Any surprise
 * (no events, more than `roundSizes` holds, a possibly cut-off season, an unknown status, a
 * started match with no score) is a failure, so the last good data is kept.
 */
export function normalizeSeasonEvents(
  json: unknown,
  rawSeason: string,
  input: SeasonInput,
): Parsed<SeasonResult> {
  const parsed = seasonEventsSchema.safeParse(json);
  if (!parsed.success) return { ok: false, error: `eventsseason: ${describeIssues(parsed.error)}` };
  const events = parsed.data.events ?? [];
  if (events.length === 0) {
    return { ok: false, error: `no matches in TheSportsDB for season ${rawSeason}` };
  }

  const roundIds = Object.keys(input.roundSizes);
  const total = Object.values(input.roundSizes).reduce((sum, size) => sum + size, 0);
  if (events.length > total) {
    return {
      ok: false,
      error: `${events.length} matches but round_sizes holds ${total}: update round_sizes in config/competitions.yaml`,
    };
  }
  if (events.length === FREE_TIER_EVENT_CAP && total > FREE_TIER_EVENT_CAP) {
    return {
      ok: false,
      error: `${events.length} matches is the free tier's cap and round_sizes holds ${total}: the season may be cut off`,
    };
  }

  const drafts: Draft[] = [];
  for (const event of events) {
    const kickoffUtc = kickoffOf(event);
    if (kickoffUtc === null) return { ok: false, error: `event ${event.idEvent}: no usable date` };
    const status = mapStatus(event.strStatus, event.strPostponed);
    if (status === null) {
      return {
        ok: false,
        error: `event ${event.idEvent}: unknown status "${event.strStatus ?? ""}"`,
      };
    }
    drafts.push({ event, kickoffUtc, status });
  }
  drafts.sort(compareDrafts);

  // One team per name, so a name is matched (and noted) once.
  const notes: string[] = [];
  const named = new Map<string, NamedTeam>();
  function teamOf(name: string, badge: string | null | undefined): Team {
    let found = named.get(name);
    if (found === undefined) {
      found = resolveTeamByName(
        name,
        badge ?? undefined,
        input.competitionId,
        input.teams,
        input.known,
      );
      named.set(name, found);
      if (found.note !== null) notes.push(found.note);
    }
    return found.team;
  }

  // The round of the n-th match: the first sizes[0] matches are round 0, and so on.
  const roundOfMatch: number[] = [];
  roundIds.forEach((roundId, roundIndex) => {
    for (let i = 0; i < (input.roundSizes[roundId] ?? 0); i++) roundOfMatch.push(roundIndex);
  });

  const built: Built[] = [];
  for (const [index, draft] of drafts.entries()) {
    const { event, kickoffUtc, status } = draft;
    const roundIndex = roundOfMatch[index] ?? 0;
    const home = teamOf(event.strHomeTeam, event.strHomeTeamBadge);
    const away = teamOf(event.strAwayTeam, event.strAwayTeamBadge);
    const match: Match = {
      id: `thesportsdb-${event.idEvent}`,
      competitionId: input.competitionId,
      round: roundName(roundIds[roundIndex] ?? ""),
      kickoffUtc,
      status,
      home: { id: home.id, name: home.name },
      away: { id: away.id, name: away.name },
      importance: 0,
      source: "thesportsdb",
    };
    // The score is only real once the match has started. The provider has no shoot-out score.
    let score: Score | null = null;
    if (status === "LIVE" || status === "FINISHED") {
      const homeGoals = parseGoals(event.intHomeScore);
      const awayGoals = parseGoals(event.intAwayScore);
      if (homeGoals === null || awayGoals === null) {
        return { ok: false, error: `event ${event.idEvent}: ${status} match without a score` };
      }
      score = { home: homeGoals, away: awayGoals };
      // "AET" is the only status that says extra time was played ("PEN" / "AP" do not).
      if (status === "FINISHED" && event.strStatus?.trim().toUpperCase() === "AET") {
        score.extraTime = true;
      }
    }
    built.push({ match, score, roundIndex });
  }

  // A level finished match: the one team that plays in a later round went through.
  for (const { match, score, roundIndex } of built) {
    if (match.status === "FINISHED" && score !== null && score.home === score.away) {
      const later = new Set<string>();
      for (const other of built) {
        if (other.roundIndex <= roundIndex) continue;
        later.add(other.match.home.id);
        later.add(other.match.away.id);
      }
      const homeThrough = later.has(match.home.id);
      const awayThrough = later.has(match.away.id);
      if (homeThrough && !awayThrough) match.tieWinnerId = match.home.id;
      if (awayThrough && !homeThrough) match.tieWinnerId = match.away.id;
    }
    if (score !== null) match.score = score;
  }

  // Every round of round_sizes is a phase, even before its matches are drawn.
  const phases: Phase[] = roundIds.map((roundId, roundIndex) => ({
    competitionId: input.competitionId,
    order: roundIndex + 1,
    name: roundName(roundId),
    kind: "ties",
    round: roundId,
    matches: built.filter((item) => item.roundIndex === roundIndex).map((item) => item.match),
  }));

  return {
    ok: true,
    data: {
      competition: {
        season: seasonLabel(rawSeason),
        matches: built.map((item) => item.match),
        phases,
        standings: [],
        leaders: { competitionId: input.competitionId, goals: [], assists: [] },
        teams: uniqueTeams([...named.values()].map((entry) => entry.team)),
      },
      notes,
    },
  };
}
