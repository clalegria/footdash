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

const eventSchema = z.object({
  id: z.string(),
  /** "2026-11-01T15:30Z": no seconds. */
  date: z.string(),
  status: z.object({
    type: z.object({ name: z.string(), state: z.string(), completed: z.boolean() }),
  }),
  competitions: z.array(z.object({ competitors: z.array(competitorSchema) })).min(1),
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
      }),
    )
    .min(1),
  events: z.array(eventSchema).default([]),
});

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

/** The first few problems of a failed parse, on one line, for the log. */
export function describeZodError(error: z.ZodError): string {
  return error.issues
    .slice(0, 3)
    .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
    .join("; ");
}
