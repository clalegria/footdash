/**
 * zod schemas for the three ESPN responses we read. They describe only the
 * fields the code uses; everything else in ESPN's JSON is ignored.
 */
import { z } from "zod";

const espnTeamSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  /** The leaders list has no shortDisplayName. */
  shortDisplayName: z.string().optional(),
  name: z.string().optional(),
  abbreviation: z.string().optional(),
  /** The scoreboard gives `logo`; standings and leaders give `logos`. */
  logo: z.string().optional(),
  logos: z.array(z.object({ href: z.string() })).optional(),
  /** Hex without "#" ("008127"); the scoreboard only, standings and leaders have none. */
  color: z.string().optional(),
  /** False for a draw placeholder ("Group C Winner", "TBD"), which also has an empty logo. */
  isActive: z.boolean().optional(),
});

export type EspnTeam = z.infer<typeof espnTeamSchema>;

const competitorSchema = z.object({
  homeAway: z.enum(["home", "away"]),
  /** A string, and "0" even before kick-off. */
  score: z.string().optional(),
  /** Penalty shoot-out goals; not seen in a league fixture yet, so read loosely. */
  shootoutScore: z.union([z.number(), z.string()]).optional(),
  team: espnTeamSchema,
});

/**
 * One entry of a scoreboard event's `details` (goals and cards). Everything is
 * optional so an odd card entry never fails the whole scoreboard.
 */
const detailSchema = z.object({
  scoringPlay: z.boolean().optional(),
  /** "Goal", "Goal - Header", "Penalty - Scored", "Own Goal", ... */
  type: z.object({ text: z.string().optional() }).optional(),
  /** "13'", "45'+1'" */
  clock: z.object({ displayValue: z.string().optional() }).optional(),
  /** The side the goal counts for: for an own goal, the team that benefited. */
  team: z.object({ id: z.string().optional() }).optional(),
  ownGoal: z.boolean().optional(),
  penaltyKick: z.boolean().optional(),
  /** True for a penalty shoot-out kick, which is not a goal of the match. */
  shootout: z.boolean().optional(),
  /** Cards: a second yellow arrives as a red card plus an unnamed yellow at the same minute. */
  redCard: z.boolean().optional(),
  yellowCard: z.boolean().optional(),
  /** The scorer first; the scoreboard has no assists. */
  athletesInvolved: z
    .array(z.object({ id: z.string().optional(), displayName: z.string().optional() }))
    .optional(),
});

export type EspnDetail = z.infer<typeof detailSchema>;

const eventSchema = z.object({
  id: z.string(),
  /** "2026-11-01T15:30Z": no seconds. */
  date: z.string(),
  /** The round the match belongs to: "quarterfinals", "4th-round", or an edition name for a one-match supercup. */
  season: z.object({ slug: z.string().optional() }).optional(),
  status: z.object({
    type: z.object({ name: z.string(), state: z.string(), completed: z.boolean() }),
    /** Absent in trimmed fixtures. */
    period: z.number().optional(),
    /** "120'+2'", "96'": the minute the match ended on. */
    displayClock: z.string().optional(),
  }),
  competitions: z
    .array(
      z.object({
        competitors: z.array(competitorSchema),
        details: z.array(detailSchema).optional(),
        /** US channels only, whatever the league: [{ market: "national", names: ["USA Net"] }]. */
        broadcasts: z
          .array(z.object({ market: z.string().optional(), names: z.array(z.string()) }))
          .optional(),
        /** Two-legged ties only: { value: 1 | 2 }. */
        leg: z.object({ value: z.number() }).optional(),
        /** Knockout ties only; `winner` is set once the series is completed. */
        series: z
          .object({
            completed: z.boolean(),
            competitors: z.array(z.object({ id: z.string(), winner: z.boolean().optional() })),
          })
          .optional(),
      }),
    )
    .min(1),
});

export type EspnEvent = z.infer<typeof eventSchema>;

export const scoreboardSchema = z.object({
  leagues: z
    .array(
      z.object({
        season: z.object({
          /** "2026-07-01T04:00Z" */
          startDate: z.string(),
          /** "2026-27 Portuguese Primeira Liga" */
          displayName: z.string(),
          type: z.object({ abbreviation: z.string().optional() }).optional(),
        }),
        /** "list" when the calendar is the competition's phases; domestic leagues have another type. */
        calendarType: z.string().optional(),
        /** Read loosely: only a "list" calendar is parsed, with `calendarSchema`. */
        calendar: z.array(z.unknown()).optional(),
      }),
    )
    .min(1),
  events: z.array(eventSchema).default([]),
});

/** A "list" calendar: one entry holding every phase, in order. */
export const calendarSchema = z
  .array(
    z.object({
      entries: z.array(
        z.object({
          /** "Group", "Rd of 16", "Semifinals", "Final" */
          label: z.string(),
          /** "1" to "8": the phase's position. */
          value: z.string(),
          startDate: z.string(),
          endDate: z.string(),
        }),
      ),
    }),
  )
  .min(1);

const standingsStatSchema = z.object({
  name: z.string(),
  /** The "overall" record entry has no numeric value. */
  value: z.number().nullable().optional(),
});

export const standingsSchema = z.object({
  children: z
    .array(
      z.object({
        name: z.string(),
        standings: z.object({
          entries: z.array(z.object({ team: espnTeamSchema, stats: z.array(standingsStatSchema) })),
        }),
      }),
    )
    .min(1),
});

const leaderSchema = z.object({
  value: z.number(),
  athlete: z.object({ displayName: z.string(), team: espnTeamSchema }),
});

export const statisticsSchema = z.object({
  stats: z.array(z.object({ name: z.string(), leaders: z.array(leaderSchema) })),
});

/**
 * The match summary, for a finished match's goals with assists. Same `scoringPlay`
 * entries as the scoreboard's details, but in `keyEvents`, and with
 * `participants` (scorer first, the assist second when ESPN has it).
 */
export const summarySchema = z.object({
  header: z.object({
    competitions: z
      .array(
        z.object({
          competitors: z.array(z.object({ homeAway: z.enum(["home", "away"]), id: z.string() })),
        }),
      )
      .min(1),
  }),
  keyEvents: z
    .array(
      z.object({
        scoringPlay: z.boolean().optional(),
        type: z.object({ text: z.string().optional() }).optional(),
        clock: z.object({ displayValue: z.string().optional() }).optional(),
        team: z.object({ id: z.string().optional() }).optional(),
        shootout: z.boolean().optional(),
        participants: z
          .array(
            z.object({
              athlete: z
                .object({ id: z.string().optional(), displayName: z.string().optional() })
                .optional(),
            }),
          )
          .optional(),
      }),
    )
    .default([]),
});

/** The first few problems of a failed parse, on one line, for the log. */
export function describeZodError(error: z.ZodError): string {
  return error.issues
    .slice(0, 3)
    .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
    .join("; ");
}
