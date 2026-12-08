/**
 * Validates a snapshot read back from disk (the previous run's output), so a
 * hand-edited or half-written file is treated as "no previous snapshot" instead
 * of crashing the run. Keep in step with Snapshot in src/model.ts.
 */
import { z } from "zod";
import type { Snapshot } from "../../src/model.js";

const resultLetterSchema = z.enum(["W", "D", "L"]);

const teamRefSchema = z.object({ id: z.string(), name: z.string() });

const scoreSchema = z.object({
  home: z.number(),
  away: z.number(),
  pens: z.object({ home: z.number(), away: z.number() }).optional(),
});

const goalSchema = z.object({
  minute: z.string(),
  side: z.enum(["home", "away"]),
  scorer: z.string(),
  scorerId: z.string().optional(),
  assist: z.string().optional(),
  assistId: z.string().optional(),
  ownGoal: z.boolean(),
  penalty: z.boolean(),
});

// Field order is the order the run writes them in, so reading a snapshot back and
// writing it again (pnpm ingest --local) leaves the file byte for byte the same.
const matchSchema = z.object({
  id: z.string(),
  competitionId: z.string(),
  round: z.string().optional(),
  stage: z.string().optional(),
  kickoffUtc: z.string(),
  status: z.enum(["SCHEDULED", "LIVE", "FINISHED", "POSTPONED", "CANCELLED"]),
  home: teamRefSchema,
  away: teamRefSchema,
  importance: z.number(),
  source: z.string(),
  leg: z.number().optional(),
  tieWinnerId: z.string().optional(),
  score: scoreSchema.optional(),
  goals: z.array(goalSchema).optional(),
  goalDetail: z.enum(["scorers", "full"]).optional(),
  redCards: z
    .array(
      z.object({
        minute: z.string(),
        side: z.enum(["home", "away"]),
        player: z.string().optional(),
      }),
    )
    .optional(),
  tvPt: z
    .object({ channels: z.array(z.string()), confidence: z.enum(["confirmed", "likely"]) })
    .optional(),
  tvAbroad: z
    .array(
      z.object({
        country: z.enum(["gb", "es", "us"]),
        channels: z.array(z.string()),
        confidence: z.enum(["confirmed", "likely"]),
      }),
    )
    .optional(),
  highlight: z.object({ url: z.string(), title: z.string(), channel: z.string() }).optional(),
});

// A snapshot written before round ids has the round as `stage` ("quarter-final"): same ids, so
// it becomes `round`. Field order is the order the run writes them in.
const phaseSchema = z.preprocess(
  (value) => {
    if (typeof value !== "object" || value === null || !("stage" in value)) return value;
    const { stage, ...rest } = value as Record<string, unknown>;
    return "round" in rest ? rest : { ...rest, round: stage };
  },
  z.object({
    competitionId: z.string(),
    order: z.number(),
    name: z.string(),
    kind: z.enum(["table", "ties"]),
    round: z.string().optional(),
    firstKickoffUtc: z.string().optional(),
    matches: z.array(matchSchema),
  }),
);

const standingRowSchema = z.object({
  competitionId: z.string(),
  group: z.string().optional(),
  position: z.number(),
  teamId: z.string(),
  played: z.number(),
  won: z.number(),
  drawn: z.number(),
  lost: z.number(),
  gf: z.number(),
  ga: z.number(),
  gd: z.number(),
  points: z.number(),
  form: z.array(resultLetterSchema),
  trend: z
    .object({
      direction: z.enum(["up", "down", "flat"]),
      ppgRecent: z.number(),
      ppgSeason: z.number(),
      posDelta7: z.number().nullable(),
      posDelta28: z.number().nullable(),
    })
    .optional(),
});

const leaderSchema = z.object({ playerName: z.string(), teamId: z.string(), value: z.number() });

export const snapshotSchema = z.object({
  generatedUtc: z.string(),
  checkedUtc: z.string().optional(),
  competitions: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      namePt: z.string().optional(),
      calendarSecondary: z.boolean().optional(),
      noCard: z.boolean().optional(),
      tier: z.enum(["A", "B", "C", "N"]),
      type: z.enum(["league", "cup", "tournament"]),
      season: z.string(),
      active: z.boolean(),
      inProgress: z.boolean().optional(),
      code: z.string(),
      flag: z.string().optional(),
      flagMark: z.string().optional(),
      ageGroup: z.boolean().optional(),
      cutLines: z.array(z.number()),
      tiebreak: z.enum(["head-to-head", "wins"]).optional(),
      defaultView: z.enum(["main", "secondary", "national"]),
      rounds: z.array(z.object({ id: z.string(), name: z.string() })).optional(),
      hostId: z.string().optional(),
      espn: z.object({ slugs: z.array(z.string()), assists: z.boolean() }).optional(),
    }),
  ),
  teams: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      shortName: z.string(),
      abbreviation: z.string(),
      links: z.object({ zerozero: z.string().optional(), transfermarkt: z.string().optional() }),
      crestUrl: z.string().optional(),
      country: z.string().optional(),
      national: z.boolean().optional(),
      colour: z
        .string()
        .regex(/^#[0-9a-f]{6}$/)
        .optional(),
    }),
  ),
  standings: z.array(standingRowSchema),
  matches: z.array(matchSchema),
  // An older snapshot has no phases.
  phases: z.array(phaseSchema).default([]),
  leaders: z.array(
    z.object({
      competitionId: z.string(),
      goals: z.array(leaderSchema),
      assists: z.array(leaderSchema),
    }),
  ),
  // Only head-to-head leagues; an older snapshot has none.
  results: z
    .array(
      z.object({
        competitionId: z.string(),
        homeId: z.string(),
        awayId: z.string(),
        homeGoals: z.number(),
        awayGoals: z.number(),
      }),
    )
    .optional(),
  sources: z.array(
    z.object({
      competitionId: z.string(),
      provider: z.string(),
      lastSuccessUtc: z.string(),
      stale: z.boolean(),
    }),
  ),
  favourites: z.array(z.string()),
  follow: z.array(z.string()),
});

/** The previous snapshot, or null if the text is not valid JSON or not a snapshot. */
export function parseSnapshot(text: string): Snapshot | null {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  const result = snapshotSchema.safeParse(json);
  if (!result.success) return null;
  // The schema mirrors Snapshot; TypeScript cannot see through "optional" under
  // exactOptionalPropertyTypes, hence the cast.
  return result.data as Snapshot;
}
