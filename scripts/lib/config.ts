/**
 * Loads and validates the YAML files in config/. A typo in a config file fails
 * here, loudly and with the path to the bad field, instead of deep inside a run.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { z } from "zod";

const CONFIG_DIR = join(import.meta.dirname, "..", "..", "config");

const tierSchema = z.enum(["A", "B", "C", "N"]);

const roundTierSchema = z.enum(["main", "secondary"]);

export const competitionSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** Short label for calendar lines, e.g. "LP". */
  code: z.string(),
  /** Flag for the header and calendar lines: a country code ("pt", "gb-eng") or "eu" / "eu-ucl" / "eu-uel" / "eu-uecl" / "conmebol". */
  flag: z.string().optional(),
  tier: tierSchema,
  type: z.enum(["league", "cup", "tournament"]),
  /** The tables view it starts in; omitted = main for Tier A, secondary for B, national for N. */
  view: z.enum(["main", "secondary", "national"]).optional(),
  /** Knockout rounds that count as main or secondary matches whoever plays; strict, so a typo fails. */
  rounds: z
    .object({
      playoff: roundTierSchema.optional(),
      "round-of-16": roundTierSchema.optional(),
      "quarter-final": roundTierSchema.optional(),
      "semi-final": roundTierSchema.optional(),
      final: roundTierSchema.optional(),
    })
    .strict()
    .optional(),
  /** A line is drawn under each of these table positions; empty when none. */
  cut_lines: z.array(z.number().int()).default([]),
  providers: z.object({
    /** football-data.org competition code, e.g. "PL". */
    footballData: z.string().optional(),
    /** api-sports.io league id; null until the probe resolves it. */
    apiFootball: z.number().int().nullable().optional(),
    /** ESPN site-API league slug, e.g. "eng.1". */
    espn: z.string().optional(),
  }),
  /** How to find the league in API-Football's list while `apiFootball` is null. */
  apiFootballSearch: z.object({ name: z.string(), country: z.string() }).optional(),
});

const competitionsFileSchema = z.object({
  active_window_days: z.object({ past: z.number().int(), future: z.number().int() }),
  competitions: z.array(competitionSchema),
});

const highlightChannelsFileSchema = z.object({
  /** Videos older than this many days are dropped from data/highlights.json. */
  keep_days: z.number().int().positive(),
  /** A video counts as a match's highlight only within this many hours after kickoff. */
  max_hours_after_kickoff: z.number().int().positive(),
  channels: z.array(
    z.object({
      name: z.string(),
      /** The channel's @handle, used to look up its id while `channel_id` is null. */
      handle: z.string().optional(),
      channel_id: z.string().nullable(),
      competitions: z.array(z.string()),
    }),
  ),
});

const teamsFileSchema = z.object({
  favourites: z.array(z.string()),
  follow: z.array(z.string()),
  hidden_competitions: z.array(z.string()),
  derbies: z.array(z.array(z.string()).length(2)),
  week_window_days: z.object({ past: z.number().int(), future: z.number().int() }),
  /** Canonical slug → flag code, for clubs whose country the domestic league can't give. */
  countries: z.record(z.string(), z.string()).default({}),
  /** Canonical slug → what we know about the team. */
  teams: z.record(
    z.string(),
    z.object({
      name: z.string(),
      aliases: z.array(z.string()).default([]),
      providers: z.object({
        footballData: z.number().int().optional(),
        /** ESPN team id (a number in YAML; compare as a string). */
        espn: z.number().int().optional(),
      }),
    }),
  ),
});

/** A rights entry: the channels for a competition, with per-team exceptions. */
const rightsEntrySchema = z.object({
  channels: z.array(z.string()),
  exceptions: z
    .array(
      z.object({
        /** Canonical team slug. */
        team: z.string(),
        /** Only when this team is at home / away; neither flag = either side. */
        home: z.boolean().optional(),
        away: z.boolean().optional(),
        channels: z.array(z.string()),
      }),
    )
    .default([]),
});

const rightsMapSchema = z.record(z.string(), rightsEntrySchema);

const broadcastersPtFileSchema = z.object({
  season: z.string(),
  competitions: rightsMapSchema,
  /** Not used yet: national teams (tier N) are not ingested. */
  national_teams: z.record(z.string(), z.object({ channels: z.array(z.string()) })).default({}),
});

const broadcastersAbroadFileSchema = z.object({
  season: z.string(),
  countries: z.object({
    gb: rightsMapSchema.default({}),
    es: rightsMapSchema.default({}),
    us: rightsMapSchema.default({}),
  }),
});

const tvOverridesFileSchema = z.object({
  /** Canonical match id → the confirmed PT channels. */
  overrides: z.record(z.string(), z.array(z.string())),
});

export type CompetitionConfig = z.infer<typeof competitionSchema>;
export type CompetitionsFile = z.infer<typeof competitionsFileSchema>;
export type HighlightChannelsFile = z.infer<typeof highlightChannelsFileSchema>;
export type TeamsFile = z.infer<typeof teamsFileSchema>;
export type RightsEntry = z.infer<typeof rightsEntrySchema>;
export type RightsMap = z.infer<typeof rightsMapSchema>;
export type BroadcastersPtFile = z.infer<typeof broadcastersPtFileSchema>;
export type BroadcastersAbroadFile = z.infer<typeof broadcastersAbroadFileSchema>;
export type TvOverridesFile = z.infer<typeof tvOverridesFileSchema>;

function loadYaml<T>(fileName: string, schema: z.ZodType<T>): T {
  const text = readFileSync(join(CONFIG_DIR, fileName), "utf8");
  const result = schema.safeParse(parse(text));
  if (!result.success) {
    throw new Error(`config/${fileName} is invalid:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

export function loadCompetitions(): CompetitionsFile {
  return loadYaml("competitions.yaml", competitionsFileSchema);
}

export function loadHighlightChannels(): HighlightChannelsFile {
  return loadYaml("highlight-channels.yaml", highlightChannelsFileSchema);
}

export function loadTeams(): TeamsFile {
  return loadYaml("teams.yaml", teamsFileSchema);
}

export function loadBroadcastersPt(): BroadcastersPtFile {
  return loadYaml("broadcasters-pt.yaml", broadcastersPtFileSchema);
}

export function loadBroadcastersAbroad(): BroadcastersAbroadFile {
  return loadYaml("broadcasters-abroad.yaml", broadcastersAbroadFileSchema);
}

export function loadTvOverrides(): TvOverridesFile {
  return loadYaml("tv-overrides.yaml", tvOverridesFileSchema);
}
