/**
 * Turns validated ESPN JSON into the canonical model (src/model.ts). Pure: no
 * network, no clock. Every ESPN quirk lives in this folder (docs/sources.md).
 */
import type {
  Competition,
  CompetitionLeaders,
  Goal,
  Leader,
  Match,
  MatchStatus,
  Phase,
  RedCard,
  Score,
  StandingRow,
  Team,
} from "../../../../src/model.js";
import { resolveTeamId, type TeamResolver, uniqueTeams } from "../../teamIdentity.js";
import type { Parsed } from "../../types.js";
import {
  calendarSchema,
  describeZodError,
  type EspnDetail,
  type EspnEvent,
  type EspnTeam,
  scoreboardSchema,
  standingsSchema,
  statisticsSchema,
  summarySchema,
} from "./schemas.js";

/** How many goal scorers and assisters to keep per competition. */
export const LEADERS_TOP_N = 10;

export type ScoreboardData = {
  /** "2026-07-01T04:00:00Z" */
  seasonStartUtc: string;
  /** The latest endDate of a list calendar's entries; null when there is no such calendar. */
  calendarEndUtc: string | null;
  /** The end date of each list-calendar entry, in the calendar's order; [] without a list calendar. */
  calendarEntryEndsUtc: string[];
  /** "2026-27" */
  season: string;
  matches: Match[];
  /** Empty unless the competition has phases; their matches are this month's only. */
  phases: Phase[];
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

/**
 * Whether a finished match went to extra time. STATUS_FINAL_AET always did; STATUS_FINAL_PEN
 * (a shoot-out) did only if the clock stopped at 105' or later, since a shoot-out can follow
 * the 90 minutes directly (clock "96'"). Checked 2026-12-10, see docs/sources.md.
 */
export function wentToExtraTime(statusName: string, displayClock: string | undefined): boolean {
  if (statusName === "STATUS_FINAL_AET") return true;
  if (statusName !== "STATUS_FINAL_PEN" || displayClock === undefined) return false;
  const found = /^(\d+)/.exec(displayClock.trim());
  return found !== null && Number(found[1]) >= 105;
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
  if (espnTeam.color !== undefined && /^[0-9a-fA-F]{6}$/.test(espnTeam.color)) {
    team.colour = `#${espnTeam.color.toLowerCase()}`;
  }
  return team;
}

/** A whole number from ESPN's score (a string, or a number for shoot-outs), or null. */
export function parseGoals(value: string | number | undefined): number | null {
  if (value === undefined) return null;
  const goals = typeof value === "number" ? value : Number.parseInt(value, 10);
  return Number.isNaN(goals) ? null : goals;
}

/** ESPN writes "45'+1'"; we show "45+1'". A plain "13'" stays. Null when there is no minute. */
export function formatMinute(displayValue: string | undefined): string | null {
  if (displayValue === undefined) return null;
  const digits = displayValue.replaceAll("'", "").trim();
  return digits === "" ? null : `${digits}'`;
}

/** What a scoreboard detail and a summary key event both say about one goal. */
type RawGoal = {
  clock: string | undefined;
  teamId: string | undefined;
  scorer: string | undefined;
  /** ESPN's athlete id, as given (a bare number string). */
  scorerId?: string | undefined;
  assist?: string | undefined;
  assistId?: string | undefined;
  ownGoal: boolean;
  penalty: boolean;
};

/**
 * One goal in the canonical shape. `side` comes from the team ESPN credits the goal
 * to, which is the benefiting team (for an own goal, not the scorer's own club).
 * Null if the minute, team or scorer is missing or the team is not one of the two.
 */
function toGoal(raw: RawGoal, homeTeamId: string, awayTeamId: string): Goal | null {
  const minute = formatMinute(raw.clock);
  if (minute === null || raw.scorer === undefined) return null;
  let side: "home" | "away";
  if (raw.teamId === homeTeamId) side = "home";
  else if (raw.teamId === awayTeamId) side = "away";
  else return null;
  const goal: Goal = {
    minute,
    side,
    scorer: raw.scorer,
    ownGoal: raw.ownGoal,
    penalty: raw.penalty,
  };
  if (raw.scorerId !== undefined) goal.scorerId = `espn-${raw.scorerId}`;
  if (raw.assist !== undefined) {
    goal.assist = raw.assist;
    if (raw.assistId !== undefined) goal.assistId = `espn-${raw.assistId}`;
  }
  return goal;
}

/** Goals per side must equal the score, or the goals list cannot be trusted. */
function goalsMatchScore(goals: Goal[], score: Score): boolean {
  const home = goals.filter((goal) => goal.side === "home").length;
  return home === score.home && goals.length - home === score.away;
}

/** No side has more goals listed than its score: a list that may still be missing some. */
function goalsWithinScore(goals: Goal[], score: Score): boolean {
  const home = goals.filter((goal) => goal.side === "home").length;
  return home <= score.home && goals.length - home <= score.away;
}

/**
 * The goals of a match from the scoreboard's `details` (scorers only, no assists). Null
 * when an entry is unreadable or the goals do not add up to the score: better no goals than
 * wrong ones. `partial` (the browser's live check) also takes a list still missing goals,
 * since ESPN can raise the score before it lists the scorer; never one with too many.
 */
export function goalsFromDetails(
  details: EspnDetail[],
  homeTeamId: string,
  awayTeamId: string,
  score: Score,
  partial = false,
): Goal[] | null {
  const goals: Goal[] = [];
  for (const detail of details) {
    if (detail.scoringPlay !== true || detail.shootout === true) continue;
    const goal = toGoal(
      {
        clock: detail.clock?.displayValue,
        teamId: detail.team?.id,
        scorer: detail.athletesInvolved?.[0]?.displayName,
        scorerId: detail.athletesInvolved?.[0]?.id,
        ownGoal: detail.ownGoal === true || detail.type?.text === "Own Goal",
        penalty: detail.penaltyKick === true,
      },
      homeTeamId,
      awayTeamId,
    );
    if (goal === null) return null;
    goals.push(goal);
  }
  if (goalsMatchScore(goals, score)) return goals;
  return partial && goalsWithinScore(goals, score) ? goals : null;
}

/**
 * The red cards of a finished match from the scoreboard's `details`, in ESPN's order.
 * A second yellow is a red card like any other. An entry with an unknown team, no
 * minute or no named player is skipped: an unnamed red is a coach's or staff's.
 */
export function redCardsFromDetails(
  details: EspnDetail[],
  homeTeamId: string,
  awayTeamId: string,
): RedCard[] {
  const cards: RedCard[] = [];
  for (const detail of details) {
    const isRed = detail.redCard === true || detail.type?.text === "Red Card";
    if (!isRed || detail.shootout === true) continue;
    const minute = formatMinute(detail.clock?.displayValue);
    if (minute === null) continue;
    let side: "home" | "away";
    if (detail.team?.id === homeTeamId) side = "home";
    else if (detail.team?.id === awayTeamId) side = "away";
    else continue;
    const player = detail.athletesInvolved?.[0]?.displayName;
    if (player === undefined || player === "") continue;
    cards.push({ minute, side, player });
  }
  return cards;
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

  // ESPN's broadcasts are the US listing: the US channel, confirmed by the provider.
  const usNames: string[] = [];
  for (const broadcast of event.competitions[0]?.broadcasts ?? []) {
    for (const channel of broadcast.names) {
      if (!usNames.includes(channel)) usNames.push(channel);
    }
  }
  // A two-legged tie: the leg, and who went through once the series is completed.
  const leg = event.competitions[0]?.leg?.value;
  if (leg !== undefined) match.leg = leg;
  const series = event.competitions[0]?.series;
  if (series?.completed === true) {
    const winnerId = series.competitors.find((c) => c.winner === true)?.id;
    if (winnerId === home.team.id) match.tieWinnerId = homeTeam.id;
    else if (winnerId === away.team.id) match.tieWinnerId = awayTeam.id;
  }

  if (usNames.length > 0) {
    match.tvAbroad = [{ country: "us", channels: usNames, confidence: "confirmed" }];
  }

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
    if (status === "FINISHED" && wentToExtraTime(name, event.status.displayClock)) {
      score.extraTime = true;
    }
    match.score = score;

    // A finished match's goals from the scoreboard; the summary adds assists later.
    if (status === "FINISHED") {
      const details = event.competitions[0]?.details ?? [];
      const goals = goalsFromDetails(details, home.team.id, away.team.id, score);
      if (goals !== null) {
        match.goals = goals;
        match.goalDetail = "scorers";
      }
      match.redCards = redCardsFromDetails(details, home.team.id, away.team.id);
    }
  }

  return { ok: true, data: { match, teams: [homeTeam, awayTeam] } };
}

/** Phase names that are a table, not a knockout: "Group", "League Phase". ESPN quirk. */
const TABLE_PHASE = /group|league/i;

/**
 * The round id of an ESPN calendar label ("Rd of 16", "Quarterfinals") or an event's
 * `season.slug` ("round-of-16", "quarterfinals"): both give the same id. The five rounds
 * every cup shares get the model's ids; any other round keeps its own kebab-case name
 * ("first-round", "4th-round", "round-of-32", "first-stage"). A name starting with a year
 * is a one-match supercup's edition ("2026 Italian Supercoppa"): its match is the final.
 */
export function roundIdOf(text: string): string {
  const kebab = text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/^rd-of-/, "round-of-");
  if (/^\d{4}(-|$)/.test(kebab)) return "final";
  if (kebab === "knockout-round-playoffs") return "playoff";
  if (kebab === "quarterfinals") return "quarter-final";
  if (kebab === "semifinals") return "semi-final";
  // The event slug is one word ("promotionrelegation-playoffs"), the calendar label two.
  if (kebab === "promotionrelegation-playoffs") return "promotion-relegation-playoffs";
  return kebab;
}

/** The round's name as ESPN writes it; an edition name becomes "Final". */
function roundNameOf(label: string): string {
  return roundIdOf(label) === "final" ? "Final" : label;
}

/** A match with its round name, keeping the field order the snapshot schema writes. */
function withRound(match: Match, name: string): Match {
  // Any earlier round is dropped, so the new name wins (a renamed qualifying phase).
  const { id, competitionId, round: _earlier, ...rest } = match;
  return { id, competitionId, round: name, ...rest };
}

/**
 * The phases of a cup or tournament from `leagues[0].calendar`, each knockout phase holding
 * its matches, and the matches with their round name. A match goes to the phase whose round
 * id equals its event's season.slug: the Taça de Portugal's calendar windows overlap, so
 * dates cannot tell the rounds apart. Only a match with no slug (or one the calendar does
 * not know) falls back to the phase whose [startDate, endDate) holds its kickoff. A cup
 * whose calendar is not a list (a one-match supercup, calendarType "day") has a single
 * "Final" phase with every match. Leagues have no phases. A table phase never holds matches.
 */
function buildPhases(
  calendarType: string | undefined,
  calendar: unknown[] | undefined,
  competitionId: string,
  competitionType: Competition["type"],
  matches: Match[],
  slugs: Map<string, string>,
): Parsed<{ phases: Phase[]; matches: Match[] }> {
  if (calendarType !== "list" || calendar === undefined) {
    if (competitionType === "league") return { ok: true, data: { phases: [], matches } };
    const finalMatches = matches.map((match) => withRound(match, "Final"));
    const phase: Phase = {
      competitionId,
      order: 1,
      name: "Final",
      kind: "ties",
      round: "final",
      matches: finalMatches,
    };
    return { ok: true, data: { phases: [phase], matches: finalMatches } };
  }
  const parsed = calendarSchema.safeParse(calendar);
  if (!parsed.success) return { ok: false, error: `calendar: ${describeZodError(parsed.error)}` };

  type Window = { phase: Phase; start: number; end: number };
  const phases: Phase[] = [];
  const windows: Window[] = [];
  const tableNames = new Map<string, string>();
  for (const entry of parsed.data[0]?.entries ?? []) {
    const order = Number.parseInt(entry.value, 10);
    const start = Date.parse(entry.startDate);
    const end = Date.parse(entry.endDate);
    if (Number.isNaN(order) || Number.isNaN(start) || Number.isNaN(end)) {
      return { ok: false, error: `calendar: bad phase "${entry.label}"` };
    }
    if (TABLE_PHASE.test(entry.label)) {
      tableNames.set(roundIdOf(entry.label), entry.label);
      phases.push({ competitionId, order, name: entry.label, kind: "table", matches: [] });
    } else {
      const phase: Phase = {
        competitionId,
        order,
        name: roundNameOf(entry.label),
        kind: "ties",
        round: roundIdOf(entry.label),
        matches: [],
      };
      phases.push(phase);
      windows.push({ phase, start, end });
    }
  }

  const rounded: Match[] = [];
  for (const match of matches) {
    const slug = slugs.get(match.id);
    const id = slug === undefined ? undefined : roundIdOf(slug);
    let target: Phase | undefined = windows.find((w) => w.phase.round === id)?.phase;
    // A group slug the calendar spells differently ("group-stage" for "Group") is still the
    // table phase, never the knockout window its date falls in.
    const tableName =
      id === undefined
        ? undefined
        : (tableNames.get(id) ?? (TABLE_PHASE.test(id) ? [...tableNames.values()][0] : undefined));
    if (target === undefined && tableName !== undefined) {
      rounded.push(withRound(match, tableName));
      continue;
    }
    if (target === undefined) {
      const kickoff = Date.parse(match.kickoffUtc);
      target = windows.find((w) => kickoff >= w.start && kickoff < w.end)?.phase;
    }
    if (target === undefined) {
      rounded.push(match);
      continue;
    }
    const withName = withRound(match, target.name);
    target.matches.push(withName);
    rounded.push(withName);
  }
  return { ok: true, data: { phases, matches: rounded } };
}

/** The latest endDate among a list calendar's entries, as a UTC ISO string; null if there is none. */
function latestCalendarEnd(
  calendarType: string | undefined,
  calendar: unknown[] | undefined,
): string | null {
  if (calendarType !== "list" || calendar === undefined) return null;
  const parsed = calendarSchema.safeParse(calendar);
  if (!parsed.success) return null;
  let latest: number | null = null;
  for (const entry of parsed.data[0]?.entries ?? []) {
    const end = Date.parse(entry.endDate);
    if (!Number.isNaN(end) && (latest === null || end > latest)) latest = end;
  }
  return latest === null ? null : new Date(latest).toISOString();
}

/** The endDate of each list-calendar entry in calendar order, as UTC ISO strings; [] if there is none. */
function calendarEntryEnds(
  calendarType: string | undefined,
  calendar: unknown[] | undefined,
): string[] {
  if (calendarType !== "list" || calendar === undefined) return [];
  const parsed = calendarSchema.safeParse(calendar);
  if (!parsed.success) return [];
  const ends: string[] = [];
  for (const entry of parsed.data[0]?.entries ?? []) {
    const end = Date.parse(entry.endDate);
    if (!Number.isNaN(end)) ends.push(new Date(end).toISOString());
  }
  return ends;
}

/** One month of the scoreboard: its matches, the teams in them, and the season's start and label. */
export function normalizeScoreboard(
  json: unknown,
  competitionId: string,
  resolver: TeamResolver,
  /** A cup's matches get a round and phases even when ESPN's calendar is not a list. */
  competitionType: Competition["type"] = "league",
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

  let matches: Match[] = [];
  const teams: Team[] = [];
  const slugs = new Map<string, string>();
  for (const event of parsed.data.events) {
    // A knockout match between two draw placeholders ("Group C Winner" v "3rd Place Group A",
    // "TBD Home" v "TBD Away")
    // says nothing yet: it is left out until ESPN names a team.
    if (isPlaceholderMatch(event)) continue;
    const result = normalizeEvent(event, competitionId, resolver);
    if (!result.ok) return { ok: false, error: `scoreboard: ${result.error}` };
    matches.push(result.data.match);
    teams.push(...result.data.teams);
    if (event.season?.slug !== undefined) slugs.set(result.data.match.id, event.season.slug);
  }

  const calendarEndUtc = latestCalendarEnd(league.calendarType, league.calendar);
  const phases = buildPhases(
    league.calendarType,
    league.calendar,
    competitionId,
    competitionType,
    matches,
    slugs,
  );
  if (!phases.ok) return { ok: false, error: `scoreboard: ${phases.error}` };
  matches = phases.data.matches;

  return {
    ok: true,
    data: {
      seasonStartUtc,
      calendarEndUtc,
      calendarEntryEndsUtc: calendarEntryEnds(league.calendarType, league.calendar),
      season: seasonLabel(league.season.displayName, league.season.type?.abbreviation),
      matches,
      phases: phases.data.phases,
      teams: uniqueTeams(teams),
    },
  };
}

/**
 * A draw placeholder team, with no logo: ESPN marks it inactive ("Group C Winner"), or names
 * it "TBD Home" / "TBD Away" and leaves it active (the U21 Euro's knockout months ahead).
 */
function isPlaceholderTeam(team: EspnTeam): boolean {
  if ((team.logo ?? "") !== "") return false;
  return team.isActive === false || /^TBD\b/.test(team.displayName);
}

/** True when both sides of the event are draw placeholders. */
function isPlaceholderMatch(event: EspnEvent): boolean {
  const competitors = event.competitions[0]?.competitors ?? [];
  return competitors.length > 0 && competitors.every((c) => isPlaceholderTeam(c.team));
}

/**
 * One phase list from the months' lists: the same phases every month, each month with
 * its own matches. A match on a month's edge may come twice, so duplicates go; oldest first.
 * A second leg joins the phase of its first leg (ESPN's windows are wrong at the edges).
 */
export function mergePhases(perMonth: Phase[][]): Phase[] {
  const byOrder = new Map<number, Phase>();
  for (const phases of perMonth) {
    for (const phase of phases) {
      const known = byOrder.get(phase.order);
      if (known === undefined) byOrder.set(phase.order, { ...phase, matches: [...phase.matches] });
      else known.matches.push(...phase.matches);
    }
  }

  // The phase of each tie's first leg, keyed by the two team ids in a fixed order.
  const pairKey = (match: Match): string => [match.home.id, match.away.id].sort().join("|");
  const firstLegPhase = new Map<string, Phase>();
  for (const phase of byOrder.values()) {
    for (const match of phase.matches) {
      if (match.leg === 1) firstLegPhase.set(pairKey(match), phase);
    }
  }
  for (const phase of byOrder.values()) {
    const staying: Match[] = [];
    for (const match of phase.matches) {
      const target = match.leg === 2 ? firstLegPhase.get(pairKey(match)) : undefined;
      if (target === undefined || target === phase) staying.push(match);
      else target.matches.push(match);
    }
    phase.matches = staying;
  }

  return [...byOrder.values()]
    .sort((a, b) => a.order - b.order)
    .map((phase) => {
      const unique = new Map<string, Match>();
      for (const match of phase.matches) unique.set(match.id, match);
      const matches = [...unique.values()].sort((a, b) => a.kickoffUtc.localeCompare(b.kickoffUtc));
      return { ...phase, matches };
    });
}

/**
 * ESPN calls some qualifier group rounds "Third Round" or, with no calendar, "Final", so they
 * come out as knockout phases. In a knockout phase each team meets one opponent; a phase
 * where a team meets two or more is a group round, and becomes a table phase (its matches
 * stay on the match list, as for any table phase). One named "Final" becomes "League Phase".
 */
export function groupRoundsAsTables(phases: Phase[]): Phase[] {
  return phases.map((phase) => {
    if (phase.kind !== "ties") return phase;
    const opponents = new Map<string, Set<string>>();
    for (const match of phase.matches) {
      const pairs: [string, string][] = [
        [match.home.id, match.away.id],
        [match.away.id, match.home.id],
      ];
      for (const [team, opponent] of pairs) {
        const seen = opponents.get(team) ?? new Set<string>();
        seen.add(opponent);
        opponents.set(team, seen);
      }
    }
    const isGroupRound = [...opponents.values()].some((seen) => seen.size >= 2);
    if (!isGroupRound) return phase;
    const name = phase.round === "final" ? "League Phase" : phase.name;
    return {
      competitionId: phase.competitionId,
      order: phase.order,
      name,
      kind: "table",
      matches: [],
    };
  });
}

/** "2026 FIFA World Cup¤ CAF Qualifying - Group A" → "Group A"; other names unchanged. */
export function shortGroupName(name: string): string {
  const group = /\bGroup\s+\S+$/.exec(name);
  return group === null ? name : group[0];
}

/**
 * The goals of one finished match from its summary: scorers and, where ESPN has them,
 * assists. The summary has no own-goal or penalty flags, so they come from the event
 * type ("Own Goal", "Penalty - Scored"). Fails if the match has no score or the goals
 * do not add up to it, and the caller keeps what it had.
 */
export function normalizeSummaryGoals(json: unknown, match: Match): Parsed<Goal[]> {
  const parsed = summarySchema.safeParse(json);
  if (!parsed.success) {
    return { ok: false, error: `summary: ${describeZodError(parsed.error)}` };
  }
  if (match.score === undefined) return { ok: false, error: "summary: match has no score" };

  const competitors = parsed.data.header.competitions[0]?.competitors ?? [];
  const homeTeamId = competitors.find((c) => c.homeAway === "home")?.id;
  const awayTeamId = competitors.find((c) => c.homeAway === "away")?.id;
  if (homeTeamId === undefined || awayTeamId === undefined) {
    return { ok: false, error: "summary: no home or away team" };
  }

  const goals: Goal[] = [];
  for (const event of parsed.data.keyEvents) {
    if (event.scoringPlay !== true || event.shootout === true) continue;
    const typeText = event.type?.text;
    const ownGoal = typeText === "Own Goal";
    const goal = toGoal(
      {
        clock: event.clock?.displayValue,
        teamId: event.team?.id,
        scorer: event.participants?.[0]?.athlete?.displayName,
        scorerId: event.participants?.[0]?.athlete?.id,
        // An own goal has no assist; the second participant is not one.
        assist: ownGoal ? undefined : event.participants?.[1]?.athlete?.displayName,
        assistId: ownGoal ? undefined : event.participants?.[1]?.athlete?.id,
        ownGoal,
        penalty: typeText === "Penalty - Scored",
      },
      homeTeamId,
      awayTeamId,
    );
    if (goal === null) return { ok: false, error: "summary: an unreadable goal" };
    goals.push(goal);
  }
  if (!goalsMatchScore(goals, match.score)) {
    return { ok: false, error: "summary: goals do not add up to the score" };
  }
  return { ok: true, data: goals };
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
      if (hasGroups) row.group = shortGroupName(child.name);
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

/**
 * The phases of a UEFA qualifying competition as the first phases of the main one: each
 * ties phase becomes round `qualifying-<espn id>` named "Qualifying <ESPN label>", and its
 * matches carry that name, so they never collide with the main rounds. A table phase is
 * dropped. The orders become 1..k in the original order.
 */
export function asQualifyingPhases(phases: Phase[]): Phase[] {
  return phases
    .filter((phase) => phase.kind === "ties")
    .sort((a, b) => a.order - b.order)
    .map((phase, index) => {
      const name = `Qualifying ${phase.name}`;
      return {
        ...phase,
        order: index + 1,
        name,
        round: `qualifying-${phase.round ?? roundIdOf(phase.name)}`,
        matches: phase.matches.map((match) => withRound(match, name)),
      };
    });
}

/** The qualifying phases first (orders 1..k), then the main phases with their orders shifted by k. */
export function joinQualifyingPhases(qualifying: Phase[], main: Phase[]): Phase[] {
  const shift = qualifying.length;
  return [...qualifying, ...main.map((phase) => ({ ...phase, order: phase.order + shift }))];
}
