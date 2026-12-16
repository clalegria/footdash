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

/** From which round a cup counts as secondary and as main; either can be left out. */
const roundThresholdsSchema = z
  .object({ secondary_from: z.string().optional(), main_from: z.string().optional() })
  .strict();

const competitionObjectSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** The Portuguese name, shown in PT; omitted = `name`. */
  name_pt: z.string().optional(),
  /** Short label for calendar lines, e.g. "LP". */
  code: z.string(),
  /** Flag for the header and calendar lines: a country code ("pt", "gb-eng") or "eu" / "eu-ucl" / "eu-uel" / "eu-uecl" / "conmebol". */
  flag: z.string().optional(),
  /** One or two characters drawn on the corner of the flag, e.g. "2" for a second tier sharing its country's flag. */
  flag_mark: z.string().min(1).max(2).optional(),
  /** An age-group national competition (U21, Olympics...): the national view groups these after the senior ones. */
  age_group: z.boolean().optional(),
  /** A club competition held only now and then (Club World Cup): first in its view while active, a one-line row at the far right otherwise. */
  occasional: z.boolean().optional(),
  /** A competition that only qualifies for another (WC or Euro qualifiers): the national view never names a winner. */
  qualifier: z.boolean().optional(),
  tier: tierSchema,
  type: z.enum(["league", "cup", "tournament"]),
  /** The tables view it starts in; omitted = main for Tier A, secondary for B, national for N. */
  view: z.enum(["main", "secondary", "national"]).optional(),
  /** From which round (by round id: "final", "4th-round", "group-stage") the matches count as secondary and as main, whoever plays; main wins where they overlap. */
  rounds: roundThresholdsSchema.optional(),
  /** "secondary": the calendar treats it like a secondary-view competition (for national ones, which cannot change view); absent = follows its view. */
  calendar: z.enum(["secondary"]).optional(),
  /** false = no column or line in any view: its matches show only in the calendar (friendlies). */
  card: z.boolean().optional(),
  /** How many matches each round has, in kick-off order (round id: count); needed by a provider that does not label rounds (TheSportsDB). */
  round_sizes: z.record(z.string(), z.number().int().positive()).optional(),
  /** On a league: the cups shown inside its card (ids of `type: cup` competitions). */
  cups: z.array(z.string()).optional(),
  /** Round ids whose matches never count toward the goals and assists leaders, besides any round named "qualifying" or "preliminary". */
  qualifying_rounds: z.array(z.string()).default([]),
  /** false = ESPN gives no assists for this league: we neither read summaries for them nor backfill. */
  espn_assists: z.boolean().default(true),
  /** A line is drawn under each of these table positions; empty when none. */
  cut_lines: z.array(z.number().int()).default([]),
  /** How teams level on points are ordered in a league table: goal difference (default), head-to-head, or most wins. */
  tiebreak: z.enum(["goal-difference", "head-to-head", "wins"]).default("goal-difference"),
  providers: z.object({
    /** football-data.org competition code, e.g. "PL". */
    footballData: z.string().optional(),
    /** api-sports.io league id; null until the probe resolves it. */
    apiFootball: z.number().int().nullable().optional(),
    /** ESPN site-API league slug, e.g. "eng.1". */
    espn: z.string().optional(),
    /** ESPN slug of the UEFA qualifying competition, merged in as the first phases, e.g. "uefa.champions_qual". */
    espn_qualifying: z.string().optional(),
    /** TheSportsDB league id, e.g. 4509; used only for cups ESPN lacks. */
    thesportsdb: z.number().int().optional(),
  }),
  /** How to find the league in API-Football's list while `apiFootball` is null. */
  apiFootballSearch: z.object({ name: z.string(), country: z.string() }).optional(),
});

/** A TheSportsDB competition needs `round_sizes`, and each `rounds` threshold must be one of them. */
export function roundSizeProblems(competition: {
  id: string;
  rounds?: { secondary_from?: string | undefined; main_from?: string | undefined } | undefined;
  round_sizes?: Record<string, number> | undefined;
  providers: { thesportsdb?: number | undefined };
}): string[] {
  const problems: string[] = [];
  const sizes = competition.round_sizes;
  if (competition.providers.thesportsdb !== undefined && sizes === undefined) {
    problems.push(`${competition.id}: providers.thesportsdb needs round_sizes`);
  }
  if (sizes !== undefined && competition.rounds !== undefined) {
    for (const roundId of [competition.rounds.secondary_from, competition.rounds.main_from]) {
      if (roundId !== undefined && !(roundId in sizes)) {
        problems.push(`${competition.id}: rounds names "${roundId}", which is not in round_sizes`);
      }
    }
  }
  return problems;
}

export const competitionSchema = competitionObjectSchema.superRefine((competition, context) => {
  for (const problem of roundSizeProblems(competition)) {
    context.addIssue({ code: "custom", message: problem, path: ["round_sizes"] });
  }
});

/** Every `cups:` entry must be a known competition of type cup, and listed by one league only. */
export function cupProblems(competitions: CompetitionConfig[]): string[] {
  const problems: string[] = [];
  const listedBy = new Map<string, string>();
  for (const league of competitions) {
    for (const cupId of league.cups ?? []) {
      const cup = competitions.find((c) => c.id === cupId);
      if (cup === undefined) {
        problems.push(`${league.id}: cups lists "${cupId}", which is not a competition`);
      } else if (cup.type !== "cup") {
        problems.push(`${league.id}: cups lists "${cupId}", which is a ${cup.type}, not a cup`);
      }
      const other = listedBy.get(cupId);
      if (other !== undefined) {
        problems.push(`"${cupId}" is listed in cups by both ${other} and ${league.id}`);
      }
      listedBy.set(cupId, league.id);
    }
  }
  return problems;
}

const competitionsFileSchema = z
  .object({
    active_window_days: z.object({ past: z.number().int(), future: z.number().int() }),
    /** An inactive Tier N competition is refetched at most this often (days). */
    national_refetch_days: z.number().int().positive().default(7),
    /** League tables mark a team up or down when its position differs from this many days ago. */
    movement_days: z.number().int().positive().default(3),
    competitions: z.array(competitionSchema),
  })
  .superRefine((file, context) => {
    for (const problem of cupProblems(file.competitions)) {
      context.addIssue({ code: "custom", message: problem, path: ["competitions"] });
    }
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
      /** The channel's highlight titles may lack a highlight word, so a title with no highlight or excluded word still counts. */
      plain_titles: z.boolean().default(false),
    }),
  ),
});

const teamsFileSchema = z.object({
  favourites: z.array(z.string()),
  follow: z.array(z.string()),
  /** National team slugs (ESPN's English name, slugified); not listed under `teams:`. */
  national_favourites: z.array(z.string()).default([]),
  national_follow: z.array(z.string()).default([]),
  hidden_competitions: z.array(z.string()),
  derbies: z.array(z.array(z.string()).length(2)),
  week_window_days: z.object({ past: z.number().int(), future: z.number().int() }),
  /** Canonical slug → flag code, for clubs whose country the domestic league can't give. */
  countries: z.record(z.string(), z.string()).default({}),
  /** Canonical slug → "#rrggbb", correcting ESPN's colour for a club; lowercased on load. */
  colours: z
    .record(
      z.string(),
      z
        .string()
        .regex(/^#[0-9a-fA-F]{6}$/)
        .transform((value) => value.toLowerCase()),
    )
    .default({}),
  /** Canonical slug → fixed short and/or full name, replacing ESPN's in both languages. */
  name_fixes: z
    .record(
      z.string(),
      z
        .object({ short: z.string().optional(), name: z.string().optional() })
        .refine((fix) => fix.short !== undefined || fix.name !== undefined, {
          message: "give short, name or both",
        }),
    )
    .default({}),
  /** Canonical slug → the club's Portuguese name, used as name and shortName in PT. */
  names_pt: z.record(z.string(), z.string()).default({}),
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
  /** National team slug → its PT channels, for that team's matches in a Tier N competition. */
  national_teams: z.record(z.string(), z.object({ channels: z.array(z.string()) })).default({}),
});

const nationalTeamsFileSchema = z.object({
  /** ESPN team abbreviation (FIFA code, e.g. "POR") → flag code ("pt"). */
  flags: z.record(z.string(), z.string()),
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

const highlightOverridesFileSchema = z.object({
  /** Canonical match id → the YouTube video id of its highlight. */
  overrides: z.record(z.string(), z.string()),
});

const feedSourceSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    column: z.enum(["pt-news", "en-news", "podcasts", "youtube"]),
    /** RSS or Atom feed; exactly one of url and channel_id. */
    url: z.url().optional(),
    /** YouTube channel id (UC...); its long-form uploads feed is read. */
    channel_id: z
      .string()
      .regex(/^UC[\w-]{22}$/)
      .optional(),
    /** YouTube only: videos longer than this are dropped (needs YOUTUBE_API_KEY). */
    max_minutes: z.number().positive().optional(),
    /** Podcasts only: the show id in open.spotify.com/show/<id>; its items open the Spotify app. */
    spotify_show: z
      .string()
      .regex(/^[A-Za-z0-9]{22}$/)
      .optional(),
    /** Case-insensitive substrings: an item whose category, title or link contains one is dropped. */
    exclude_categories: z.array(z.string()).default([]),
    exclude_title: z.array(z.string()).default([]),
    exclude_url: z.array(z.string()).default([]),
  })
  .superRefine((source, context) => {
    if ((source.url === undefined) === (source.channel_id === undefined)) {
      context.addIssue({ code: "custom", message: "give exactly one of url and channel_id" });
    }
    if (source.max_minutes !== undefined && source.channel_id === undefined) {
      context.addIssue({ code: "custom", message: "max_minutes only works with channel_id" });
    }
    if (source.spotify_show !== undefined && source.column !== "podcasts") {
      context.addIssue({
        code: "custom",
        message: "spotify_show only works in the podcasts column",
      });
    }
  });

const feedsFileSchema = z.object({
  /** Case-insensitive words: a news item (pt-news, en-news) whose title has one is dropped. */
  not_football: z.array(z.string()).default([]),
  sources: z.array(feedSourceSchema),
});

export type CompetitionConfig = z.infer<typeof competitionSchema>;
export type CompetitionsFile = z.infer<typeof competitionsFileSchema>;
export type HighlightChannelsFile = z.infer<typeof highlightChannelsFileSchema>;
export type NationalTeamsFile = z.infer<typeof nationalTeamsFileSchema>;
export type TeamsFile = z.infer<typeof teamsFileSchema>;
export type RightsEntry = z.infer<typeof rightsEntrySchema>;
export type RightsMap = z.infer<typeof rightsMapSchema>;
export type BroadcastersPtFile = z.infer<typeof broadcastersPtFileSchema>;
export type BroadcastersAbroadFile = z.infer<typeof broadcastersAbroadFileSchema>;
export type TvOverridesFile = z.infer<typeof tvOverridesFileSchema>;
export type HighlightOverridesFile = z.infer<typeof highlightOverridesFileSchema>;
export type FeedSourceConfig = z.infer<typeof feedSourceSchema>;
export type FeedsFile = z.infer<typeof feedsFileSchema>;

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

export function loadNationalTeams(): NationalTeamsFile {
  return loadYaml("national-teams.yaml", nationalTeamsFileSchema);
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

export function loadHighlightOverrides(): HighlightOverridesFile {
  return loadYaml("highlight-overrides.yaml", highlightOverridesFileSchema);
}

export function loadFeeds(): FeedsFile {
  return loadYaml("feeds.yaml", feedsFileSchema);
}
