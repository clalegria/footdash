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

const competitionSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** Short label for calendar lines, e.g. "LP". */
  code: z.string(),
  /** Flag for the header and calendar lines: a country code ("pt", "gb-eng") or "eu". */
  flag: z.string().optional(),
  tier: tierSchema,
  type: z.enum(["league", "cup", "tournament"]),
  /** The tables view it starts in; omitted = main for Tier A, secondary for B, national for N. */
  view: z.enum(["main", "secondary", "national"]).optional(),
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

export type CompetitionConfig = z.infer<typeof competitionSchema>;
export type CompetitionsFile = z.infer<typeof competitionsFileSchema>;
export type HighlightChannelsFile = z.infer<typeof highlightChannelsFileSchema>;
export type TeamsFile = z.infer<typeof teamsFileSchema>;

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
