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
  tier: tierSchema,
  type: z.enum(["league", "cup", "tournament"]),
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

export type CompetitionConfig = z.infer<typeof competitionSchema>;
export type CompetitionsFile = z.infer<typeof competitionsFileSchema>;
export type HighlightChannelsFile = z.infer<typeof highlightChannelsFileSchema>;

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
