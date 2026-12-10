/**
 * Reads one ESPN scoreboard (a day of one league) into live updates. Pure: no network, no
 * clock. The ESPN parsing is the ingest's own (scripts/ingest/providers/espn/), so the
 * browser and the hourly snapshot read a goal or a status the same way.
 */
import { z } from "zod";
import {
  goalsFromDetails,
  mapStatus,
  parseGoals,
  redCardsFromDetails,
  wentToExtraTime,
} from "../../scripts/ingest/providers/espn/normalize.js";
import { type EspnEvent, scoreboardSchema } from "../../scripts/ingest/providers/espn/schemas.js";
import type { LiveClock, Score } from "../model.js";
import type { LiveUpdate } from "./types.js";

/**
 * What the ingest's scoreboard schema leaves out: where the match is on the clock.
 * Parsed from the same JSON, event by event, and joined by id.
 */
const clockSchema = z.object({
  events: z
    .array(
      z.object({
        id: z.string(),
        status: z.object({
          /** 1 and 2 are the halves; extra time and the shoot-out are further on. */
          period: z.number().optional(),
          /** "67'", "45'+2'", "0'" */
          displayClock: z.string().optional(),
        }),
      }),
    )
    .default([]),
});

/** An ESPN event with its clock, as the scoreboard gave it. */
export type ScoreboardEntry = {
  event: EspnEvent;
  period: number | undefined;
  displayClock: string | undefined;
};

/** The events of a scoreboard by ESPN event id, or null when the JSON is not a scoreboard. */
export function parseScoreboard(json: unknown): Map<string, ScoreboardEntry> | null {
  const board = scoreboardSchema.safeParse(json);
  const clocks = clockSchema.safeParse(json);
  if (!board.success || !clocks.success) return null;
  const entries = new Map<string, ScoreboardEntry>();
  for (const event of board.data.events) {
    const status = clocks.data.events.find((e) => e.id === event.id)?.status;
    entries.set(event.id, { event, period: status?.period, displayClock: status?.displayClock });
  }
  return entries;
}

// ESPN's `dates=` is the day in New York, not in UTC: a 00:30Z kick-off is on the day before
// (docs/sources.md). Intl gives New York's daylight-saving shift for free.
const NEW_YORK_DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** The `dates=` value ("20261206") of the scoreboard day that holds a kick-off. */
export function espnDay(kickoffUtc: string): string {
  const parts = NEW_YORK_DAY.formatToParts(new Date(kickoffUtc));
  const part = (type: string): string => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}${part("month")}${part("day")}`;
}

/**
 * Status names that mean play is stopped, checked against ESPN's own list (unverified except
 * half-time: no extra-time match has been seen live yet). Any other name has no pause.
 */
const PAUSES: Record<string, LiveClock["pause"]> = {
  STATUS_HALFTIME: "half-time",
  STATUS_END_OF_REGULATION: "extra-time-break",
  STATUS_END_OF_EXTRATIME: "extra-time-break",
  STATUS_SHOOTOUT: "shoot-out",
};

/** The pause a status name stands for; none for a name we do not know. */
export function pauseOf(statusName: string): LiveClock["pause"] {
  return PAUSES[statusName];
}

/** "67'" is minute 67 with no added time; "45'+2'" is minute 45 plus 2. Null for anything else. */
export function parseDisplayClock(
  displayClock: string,
): { minute: number; addedMinutes: number } | null {
  const found = /^(\d+)'?(?:\s*\+\s*(\d+)'?)?$/.exec(displayClock.trim());
  if (found === null) return null;
  return { minute: Number(found[1]), addedMinutes: found[2] === undefined ? 0 : Number(found[2]) };
}

/** Where a live match stood at the check, or undefined when the scoreboard gave no clock. */
export function liveClockOf(
  entry: ScoreboardEntry,
  statusName: string,
  checkedUtc: string,
): LiveClock | undefined {
  if (entry.period === undefined) return undefined;
  const pause = pauseOf(statusName);
  const parsed = entry.displayClock === undefined ? null : parseDisplayClock(entry.displayClock);
  // A stopped match with a clock we cannot read (a shoot-out) still tells the pause.
  if (parsed === null && pause === undefined) return undefined;
  const clock: LiveClock = {
    period: entry.period,
    minute: parsed?.minute ?? 0,
    addedMinutes: parsed?.addedMinutes ?? 0,
    checkedUtc,
  };
  if (pause !== undefined) clock.pause = pause;
  return clock;
}

/**
 * What one ESPN event says about its match, or null when it says nothing new: a match ESPN
 * still has as scheduled, a state we do not know, or an event without both teams.
 * Goals come from the event's own details (scorers only). A list still missing goals is kept
 * (ESPN can raise the score before it names the scorer); one with too many is left out.
 */
export function updateFromEntry(entry: ScoreboardEntry, checkedUtc: string): LiveUpdate | null {
  const { event } = entry;
  const competition = event.competitions[0];
  const home = competition?.competitors.find((c) => c.homeAway === "home");
  const away = competition?.competitors.find((c) => c.homeAway === "away");
  if (competition === undefined || home === undefined || away === undefined) return null;

  const { name, state, completed } = event.status.type;
  const status = mapStatus(name, state, completed);
  if (status === null || status === "SCHEDULED") return null;

  const update: LiveUpdate = { status };
  if (status === "LIVE" || status === "FINISHED") {
    const homeGoals = parseGoals(home.score);
    const awayGoals = parseGoals(away.score);
    if (homeGoals !== null && awayGoals !== null) {
      const score: Score = { home: homeGoals, away: awayGoals };
      const homePens = parseGoals(home.shootoutScore);
      const awayPens = parseGoals(away.shootoutScore);
      if (homePens !== null && awayPens !== null) score.pens = { home: homePens, away: awayPens };
      if (status === "FINISHED" && wentToExtraTime(name, entry.displayClock)) {
        score.extraTime = true;
      }
      update.score = score;

      const details = competition.details ?? [];
      const goals = goalsFromDetails(details, home.team.id, away.team.id, score, true);
      if (goals !== null) {
        update.goals = goals;
        update.goalDetail = "scorers";
      }
      update.redCards = redCardsFromDetails(details, home.team.id, away.team.id);
    }
  }
  if (status === "LIVE") {
    const clock = liveClockOf(entry, name, checkedUtc);
    if (clock !== undefined) update.liveClock = clock;
  }
  return update;
}
