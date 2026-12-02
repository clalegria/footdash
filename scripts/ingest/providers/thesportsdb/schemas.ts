/**
 * zod schemas for the two TheSportsDB responses we read (free key, v1). They describe only
 * the fields the code uses; everything else in the JSON is ignored.
 */
import { z } from "zod";

/** `lookupleague.php?id=<id>`: only the season the league is in now, e.g. "2026-2027" or "2026". */
export const leagueSchema = z.object({
  leagues: z
    .array(
      z.object({
        strCurrentSeason: z.string(),
      }),
    )
    .min(1),
});

/** A score is a string ("2") once the match has started and null before. */
const scoreText = z.string().nullable().optional();

const eventSchema = z.object({
  idEvent: z.string(),
  /** "2026-01-10T20:00:00": UTC, no zone suffix. */
  strTimestamp: z.string().nullable().optional(),
  /** "2026-01-10" and "20:00:00": the fallback when the timestamp is missing. */
  dateEvent: z.string().nullable().optional(),
  strTime: z.string().nullable().optional(),
  strHomeTeam: z.string(),
  strAwayTeam: z.string(),
  intHomeScore: scoreText,
  intAwayScore: scoreText,
  /** "FT", "AET", "PEN", "NS", "PST", ... */
  strStatus: z.string().nullable().optional(),
  /** "yes" or "no". */
  strPostponed: z.string().nullable().optional(),
  strHomeTeamBadge: z.string().nullable().optional(),
  strAwayTeamBadge: z.string().nullable().optional(),
});

export type TsdbEvent = z.infer<typeof eventSchema>;

/** `eventsseason.php?id=<id>&s=<season>`: `events` is null for a season with no matches. */
export const seasonEventsSchema = z.object({
  events: z.array(eventSchema).nullable(),
});
