/**
 * `pnpm ingest`: fetches the competitions (Tier A, B, C and N, from ESPN; TheSportsDB for the
 * two Portuguese cups ESPN lacks, those with `providers.thesportsdb`) and writes
 * public/data/dashboard.json (the Snapshot in src/model.ts).
 *
 * Modes (args.ts): no flags = full fetch; `--local` = no network, re-apply config to the
 * previous snapshot; `--competitions a,b` = fetch only those, carry the rest over;
 * `--only goals` / `--only highlights` = fetch one kind of data on the previous snapshot.
 * Every mode ends in applyConfig (local.ts), the one place that applies config, then in
 * stampSnapshot (stamp.ts): checkedUtc is this run, generatedUtc the last data change.
 * pnpm push-data uploads the result to R2; pnpm pull-data fetches it back.
 *
 * Goals and assists leaderboards are counted by us from data/goals/<competition>.json, the
 * season's goals per finished match, which every fetch of a league updates (scorers from the
 * scoreboard, assists from match summaries, older matches a few at a time); ESPN's own
 * leaderboards are only the fallback.
 *
 * YouTube highlight videos go to data/highlights.json: a full fetch and `--only highlights`
 * refresh it, other modes only read it. Every mode matches its videos to finished matches.
 * With YOUTUBE_API_KEY (from .env) the videos come from the Data API, paged back to
 * keep_days; otherwise, or when the API fails for a channel, from the 15-entry RSS feed.
 * A YouTube failure never fails the run or touches the ESPN data.
 *
 * This is the only ingest file that reads or writes files and reads the clock;
 * everything it calls is pure, except the ESPN, TheSportsDB and YouTube providers, which do the fetching.
 * Each competition is fetched as a unit: if any call fails, its previous data is
 * kept and marked stale.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { CompetitionLeaders, Match, Snapshot } from "../../src/model.js";
import {
  type CompetitionConfig,
  type HighlightChannelsFile,
  loadBroadcastersAbroad,
  loadBroadcastersPt,
  loadCompetitions,
  loadHighlightChannels,
  loadHighlightOverrides,
  loadNationalTeams,
  loadTeams,
  loadTvOverrides,
  type TeamsFile,
} from "../lib/config.js";
import { type OnlyKind, parseArgs, unknownIds } from "./args.js";
import { buildCompetitionData, hostOf, needsFullHistory, type Windows } from "./build.js";
import {
  applyBackfill,
  backfillCandidates,
  countLeaders,
  countPending,
  type GoalStore,
  parseGoalStore,
  qualifyingMatchIds,
  serializeGoalStore,
  updateGoalStore,
} from "./goalStore.js";
import { applyFetchedGoals, planGoalDetails } from "./goals.js";
import { type HighlightStore, mergeHighlights, parseHighlightStore } from "./highlightStore.js";
import type { HighlightReport } from "./highlights.js";
import { applyConfig } from "./local.js";
import { mergeWithPrevious, type Outcome } from "./merge.js";
import { withMovement } from "./movement.js";
import { isNationalFresh } from "./national.js";
import {
  fetchEspnBackfill,
  fetchEspnCompetition,
  fetchEspnGoalDetails,
} from "./providers/espn/index.js";
import { fetchTheSportsDbCompetition } from "./providers/thesportsdb/index.js";
import { fetchChannelFeeds } from "./providers/youtube/index.js";
import { parseSnapshot } from "./snapshotSchema.js";
import { stampSnapshot } from "./stamp.js";
import {
  emptyHistory,
  parseStandingsHistory,
  recordStandings,
  type StandingsHistory,
  withHistoryPositions,
} from "./standingsHistory.js";
import { createTeamResolver, type TeamResolver, uniqueTeams } from "./teamIdentity.js";
import type { TvConfig } from "./tv.js";
import type { CompetitionResult, ProviderCompetition } from "./types.js";

const ROOT = join(import.meta.dirname, "..", "..");
const SNAPSHOT_PATH = join(ROOT, "public", "data", "dashboard.json");
const HISTORY_PATH = join(ROOT, "state", "standings-history.json");
const DAY_MS = 24 * 60 * 60 * 1000;
const HIGHLIGHTS_PATH = join(ROOT, "data", "highlights.json");
const GOALS_DIR = join(ROOT, "data", "goals");
/** Older matches whose summary is read per competition per run, at most. */
const BACKFILL_BUDGET = 40;
/**
 * And for the whole run: ~2 s each (gap plus a ~450 KB download), so ~5 min, well inside
 * the workflow's 30-minute timeout; the hourly runs on matchdays add theirs.
 */
const BACKFILL_RUN_BUDGET = 150;
/** What is left of BACKFILL_RUN_BUDGET in this run. */
let backfillLeft = BACKFILL_RUN_BUDGET;
/** A slower gap than the window's summaries, as these are not urgent. */
const BACKFILL_GAP_MS = 1000;
/** Set when a backfill request fails: the rest of the run leaves the backfill alone. */
let backfillStopped = false;
/** Per league with assists, how many matches still wait for their summary: for the run's last log line. */
const backfillPending: { id: string; pending: number }[] = [];
const UNMATCHED_PATH = join(ROOT, "docs", "unmatched-teams.md");
const UNMATCHED_HEADER =
  "# Unmatched teams\n\nTeams whose slug clashed with another team, and TheSportsDB team names that nothing in config/teams.yaml or the snapshot matched. Map them in config/teams.yaml.\n\n";

// Keys (YOUTUBE_API_KEY) come from .env locally; CI has no file and uses Actions secrets.
const ENV_PATH = join(ROOT, ".env");
if (existsSync(ENV_PATH)) process.loadEnvFile(ENV_PATH);

/** The stored table positions; empty when the file is missing or unreadable. */
function readStandingsHistory(): StandingsHistory {
  if (!existsSync(HISTORY_PATH)) {
    console.log("state/standings-history.json: missing, history starts fresh");
    return emptyHistory();
  }
  const history = parseStandingsHistory(readFileSync(HISTORY_PATH, "utf8"));
  if (history === null) {
    console.warn("state/standings-history.json is unreadable: starting it again");
    return emptyHistory();
  }
  return history;
}

function readPreviousSnapshot(): Snapshot | null {
  if (!existsSync(SNAPSHOT_PATH)) return null;
  const previous = parseSnapshot(readFileSync(SNAPSHOT_PATH, "utf8"));
  if (previous === null) console.warn("previous dashboard.json is unreadable: ignoring it");
  return previous;
}

/** The highlight store; null when the file is missing or unreadable. */
function readHighlightStore(): HighlightStore | null {
  if (!existsSync(HIGHLIGHTS_PATH)) return null;
  const store = parseHighlightStore(readFileSync(HIGHLIGHTS_PATH, "utf8"));
  if (store === null) console.warn("data/highlights.json is unreadable: ignoring it");
  return store;
}

/**
 * Fetches the YouTube channels (those covering `ids`, or all when null), merges the videos
 * into data/highlights.json and logs one line per channel. Never throws: a failure leaves
 * the store as it was.
 */
async function refreshHighlights(
  file: HighlightChannelsFile,
  ids: string[] | null,
  now: Date,
): Promise<void> {
  try {
    const channels = file.channels.filter(
      (channel) => ids === null || channel.competitions.some((id) => ids.includes(id)),
    );
    // An empty YOUTUBE_API_KEY counts as no key.
    const apiKey = process.env.YOUTUBE_API_KEY?.trim() || null;
    const cutoffUtc = new Date(now.getTime() - file.keep_days * 24 * 60 * 60 * 1000).toISOString();
    console.log(apiKey === null ? "youtube: RSS (no YOUTUBE_API_KEY)" : "youtube: Data API");
    const fetches = await fetchChannelFeeds(channels, { apiKey, cutoffUtc });
    const store = mergeHighlights(readHighlightStore(), fetches, file.keep_days, now);
    for (const fetched of fetches) {
      if (fetched.status === "ok") {
        const note = fetched.note === undefined ? "" : ` ${fetched.note}`;
        console.log(`youtube ${fetched.channel}: ok${note}, ${fetched.videos.length} videos`);
      } else if (fetched.status === "failed") {
        console.warn(`youtube ${fetched.channel}: STALE, kept old videos (${fetched.reason})`);
      } else {
        console.log(`youtube ${fetched.channel}: skipped (${fetched.reason})`);
      }
    }
    mkdirSync(dirname(HIGHLIGHTS_PATH), { recursive: true });
    writeFileSync(HIGHLIGHTS_PATH, `${JSON.stringify(store, null, 2)}\n`);
    console.log(`wrote data/highlights.json: ${store.videos.length} videos`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`youtube: failed, highlights not refreshed (${message})`);
  }
}

const MAX_UNMATCHED_LINES = 20;

function logHighlightReport(report: HighlightReport): void {
  console.log(`highlights: matched ${report.matched} of ${report.finished} finished matches`);
  if (report.unmatchedTitles.length > 0) {
    console.log("highlight videos that matched no single match (add team aliases in teams.yaml?):");
  }
  for (const title of report.unmatchedTitles.slice(0, MAX_UNMATCHED_LINES)) {
    console.log(`  ${title}`);
  }
  const more = report.unmatchedTitles.length - MAX_UNMATCHED_LINES;
  if (more > 0) console.log(`  ... and ${more} more`);
}

/**
 * Goals and assists for the finished matches of one competition. Summaries already
 * read in an earlier run are reused; a failed request leaves the scoreboard's scorers
 * in place and is tried again next run. `assists` false (config `espn_assists`) fetches none.
 */
async function addGoalDetails(
  slug: string,
  competitionId: string,
  matches: Match[],
  previous: Snapshot | null,
  assists: boolean,
): Promise<Match[]> {
  const previousMatches = previous?.matches.filter((m) => m.competitionId === competitionId) ?? [];
  const plan = planGoalDetails(matches, previousMatches);
  // A league whose summaries have no assists gains nothing from them.
  const details = await fetchEspnGoalDetails(slug, assists ? plan.toFetch : []);
  console.log(
    `${competitionId}: goals fetched ${details.goals.size}, reused ${plan.reused}, failed ${details.failed}`,
  );
  return applyFetchedGoals(plan.matches, details.goals);
}

/**
 * The competition's leaderboards counted from data/goals/<id>.json: the store is updated
 * with this run's matches, older matches' summaries are backfilled (a few per run, none in a
 * league without assists), the file is written when it changed, and the counts come back. A
 * store that cannot be read starts empty; one that cannot be written changes nothing else.
 */
async function countOwnLeaders(
  config: CompetitionConfig,
  slug: string,
  provider: ProviderCompetition,
  windowMatches: Match[],
  espnLeaders: CompetitionLeaders,
  skipBackfill: boolean,
): Promise<CompetitionLeaders> {
  const path = join(GOALS_DIR, `${config.id}.json`);
  const text = existsSync(path) ? readFileSync(path, "utf8") : null;
  let store: GoalStore | null = text === null ? null : parseGoalStore(text);
  if (text !== null && store === null)
    console.warn(`data/goals/${config.id}.json is unreadable: starting it again`);
  // Qualifying rounds never count toward leaders.
  const qualifying = qualifyingMatchIds(provider.phases, config.qualifying_rounds);
  store = updateGoalStore(store, provider.season, provider.matches, windowMatches, qualifying);

  // An idle Tier N competition keeps ESPN's assists (countLeaders' fallback): no backfill.
  const backfill = config.espn_assists && !skipBackfill;
  if (backfill) {
    if (backfillStopped || backfillLeft === 0) {
      console.log(`${config.id}: assists backfill skipped, left ${countPending(store)}`);
    } else {
      const windowIds = new Set(windowMatches.map((match) => match.id));
      const limit = Math.min(BACKFILL_BUDGET, backfillLeft);
      const candidates = backfillCandidates(store, provider.matches, windowIds, limit);
      if (candidates.length > 0) {
        backfillLeft -= candidates.length;
        const fetchedBackfill = await fetchEspnBackfill(slug, candidates, BACKFILL_GAP_MS);
        store = applyBackfill(store, candidates, fetchedBackfill.goals, fetchedBackfill.unreadable);
        backfillStopped = fetchedBackfill.stopped;
        const note = fetchedBackfill.stopped ? " (a request failed: stopped)" : "";
        const unreadable =
          fetchedBackfill.unreadable.length > 0
            ? `, unreadable ${fetchedBackfill.unreadable.length}`
            : "";
        console.log(
          `${config.id}: assists backfill fetched ${fetchedBackfill.goals.size}${unreadable}, left ${countPending(store)}${note}`,
        );
      }
    }
  }

  if (backfill) backfillPending.push({ id: config.id, pending: countPending(store) });

  try {
    const newText = serializeGoalStore(store);
    if (newText !== text) {
      mkdirSync(GOALS_DIR, { recursive: true });
      writeFileSync(path, newText);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`data/goals/${config.id}.json: not written (${message})`);
  }
  return countLeaders(store, config.id, espnLeaders, config.espn_assists);
}

/** One line at the end of a run: how far the assists backfill has got across the leagues fetched. */
function logBackfillProgress(): void {
  if (backfillPending.length === 0) return;
  const waiting = backfillPending.filter((entry) => entry.pending > 0);
  const done = backfillPending.length - waiting.length;
  const list = waiting.map((entry) => `${entry.id} ${entry.pending}`).join(", ");
  console.log(
    `assists backfill: complete ${done} of ${backfillPending.length} leagues${list === "" ? "" : `; pending ${list}`}`,
  );
}

/**
 * Adds each line (a slug clash, or a TheSportsDB name nothing matched) once: a rerun must
 * not repeat lines.
 */
function recordCollisions(collisions: string[]): void {
  if (collisions.length === 0) return;
  if (!existsSync(UNMATCHED_PATH)) writeFileSync(UNMATCHED_PATH, UNMATCHED_HEADER);
  const existing = readFileSync(UNMATCHED_PATH, "utf8");
  for (const collision of new Set(collisions)) {
    const line = `- ${collision}`;
    if (!existing.includes(line)) appendFileSync(UNMATCHED_PATH, `${line}\n`);
    console.warn(`team identity: ${collision}`);
  }
}

function logOutcome(outcome: Outcome): void {
  if (outcome.kind === "ok") {
    console.log(`${outcome.competitionId}: ok`);
  } else if (outcome.kind === "kept") {
    console.log(`${outcome.competitionId}: kept from previous snapshot`);
  } else if (outcome.kind === "stale") {
    console.warn(
      `${outcome.competitionId}: STALE, kept data from ${outcome.lastSuccessUtc} (${outcome.reason})`,
    );
  } else {
    console.error(`${outcome.competitionId}: FAILED, no previous data (${outcome.reason})`);
  }
}

/**
 * Fetches and builds one competition. A failure is a value, never a crash. A competition with
 * `providers.thesportsdb` comes from TheSportsDB (names matched to `teamConfigs` and the
 * previous snapshot's teams); every other from ESPN, with goal details from ESPN only.
 */
async function fetchOne(
  config: CompetitionConfig,
  previous: Snapshot | null,
  now: Date,
  futureDays: number,
  windows: Windows,
  resolver: TeamResolver,
  allConfigs: CompetitionConfig[],
  teamConfigs: TeamsFile["teams"],
  forceFullHistory: boolean,
): Promise<CompetitionResult> {
  const useTheSportsDb = config.providers.thesportsdb !== undefined;
  const provider = useTheSportsDb ? "thesportsdb" : "espn";
  const providerKey = useTheSportsDb
    ? `TheSportsDB ${config.providers.thesportsdb}`
    : (config.providers.espn ?? "no slug");
  console.log(`fetching ${config.id} (${providerKey})`);
  try {
    // A Tier C cup goes back as far as either window does.
    const pastDays = Math.max(windows.week.past, windows.active.past);
    const previousPhases = previous?.phases.filter((p) => p.competitionId === config.id) ?? [];
    // A cup with no phases yet, or a finished match whose red cards were never read, needs
    // its whole season once; after that the window is enough.
    const previousMatches = previous?.matches.filter((m) => m.competitionId === config.id) ?? [];
    // --full-history forces it for every cup of this run.
    const fullHistory = forceFullHistory || needsFullHistory(previousPhases, previousMatches);
    const fetched = useTheSportsDb
      ? await fetchTheSportsDbCompetition(
          config,
          teamConfigs,
          previous?.teams ?? [],
          resolver.collisions,
        )
      : await fetchEspnCompetition(config, now, pastDays, futureDays, resolver, fullHistory);
    if (!fetched.ok) {
      return { kind: "failed", competitionId: config.id, provider, error: fetched.error };
    }
    const previousCompetition = previous?.competitions.find((c) => c.id === config.id);
    const data = buildCompetitionData(
      config,
      fetched.data,
      now,
      windows,
      {
        phases: previousPhases,
        rounds: previousCompetition?.rounds,
        season: previousCompetition?.season,
        teams: previous?.teams,
      },
      hostOf(config, allConfigs),
    );
    // Goal details are ESPN-only: TheSportsDB's matches keep none.
    if (!useTheSportsDb && config.providers.espn !== undefined) {
      const slug = config.providers.espn;
      data.matches = await addGoalDetails(
        slug,
        config.id,
        data.matches,
        previous,
        config.espn_assists,
      );
      // A Tier C cup and a competition without a card have no leaders.
      if (config.tier !== "C" && config.card !== false) {
        data.leaders = await countOwnLeaders(
          config,
          slug,
          fetched.data,
          data.matches,
          data.leaders,
          config.tier === "N" && !data.competition.active,
        );
        // A scorer's club may not be in the table (a qualifying round): keep it in the snapshot.
        const known = new Set(data.teams.map((team) => team.id));
        const leaderTeamIds = new Set(
          [...data.leaders.goals, ...data.leaders.assists].map((leader) => leader.teamId),
        );
        const candidates = uniqueTeams([...fetched.data.teams, ...(previous?.teams ?? [])]);
        const missing = candidates.filter(
          (team) => leaderTeamIds.has(team.id) && !known.has(team.id),
        );
        data.teams = [...data.teams, ...missing];
      }
    }
    return { kind: "ok", competitionId: config.id, provider, data };
  } catch (error) {
    // A bug in one competition's code must not lose the others' data.
    const message = error instanceof Error ? error.message : String(error);
    return { kind: "failed", competitionId: config.id, provider, error: `unexpected: ${message}` };
  }
}

/** What an `--only` run needs: the previous snapshot, the configs, the competitions to touch. */
type OnlyContext = {
  previous: Snapshot;
  configs: CompetitionConfig[];
  /** null = every competition in the snapshot. */
  ids: string[] | null;
  now: Date;
  highlightFile: HighlightChannelsFile;
};

/** `--only goals`: match summaries for the matches already in the snapshot. */
async function onlyGoals(context: OnlyContext): Promise<Snapshot> {
  const { previous, configs, ids } = context;
  const updated = new Map<string, Match>();
  for (const competition of previous.competitions) {
    if (ids !== null && !ids.includes(competition.id)) continue;
    const slug = configs.find((c) => c.id === competition.id)?.providers.espn;
    if (slug === undefined) continue;
    const matches = previous.matches.filter((m) => m.competitionId === competition.id);
    const assists = configs.find((c) => c.id === competition.id)?.espn_assists ?? true;
    const withGoals = await addGoalDetails(slug, competition.id, matches, previous, assists);
    for (const match of withGoals) updated.set(match.id, match);
  }
  return { ...previous, matches: previous.matches.map((m) => updated.get(m.id) ?? m) };
}

/** `--only highlights`: refreshes the video store; the snapshot is matched against it later. */
async function onlyHighlights(context: OnlyContext): Promise<Snapshot> {
  await refreshHighlights(context.highlightFile, context.ids, context.now);
  return context.previous;
}

/**
 * One function per `--only` kind; the type makes the compiler ask for one when a kind is
 * added to ONLY_KINDS in args.ts.
 */
const ONLY_RUNNERS: Record<OnlyKind, (context: OnlyContext) => Promise<Snapshot>> = {
  goals: onlyGoals,
  highlights: onlyHighlights,
};

function fail(message: string): void {
  console.error(message);
  process.exitCode = 1;
}

async function main(): Promise<void> {
  const parsed = parseArgs(process.argv.slice(2));
  if (!parsed.ok) return fail(parsed.error);
  const args = parsed.data;

  const now = new Date();
  const competitionsFile = loadCompetitions();
  const teamsFile = loadTeams();
  const windows = {
    week: teamsFile.week_window_days,
    active: competitionsFile.active_window_days,
    movementDays: competitionsFile.movement_days,
  };
  // Fetch far enough ahead for both windows.
  const futureDays = Math.max(windows.week.future, windows.active.future);

  const competitions = competitionsFile.competitions;
  const unknown = unknownIds(
    args.competitions ?? [],
    competitions.map((c) => c.id),
  );
  if (unknown.length > 0) {
    return fail(`unknown competition: ${unknown.join(", ")} (not in competitions.yaml)`);
  }

  const tv: TvConfig = {
    pt: loadBroadcastersPt(),
    abroad: loadBroadcastersAbroad(),
    overrides: loadTvOverrides(),
  };
  const highlightFile = loadHighlightChannels();
  const previous = readPreviousSnapshot();
  let snapshot: Snapshot;

  if (args.local || args.only !== null) {
    if (previous === null) return fail("no previous snapshot to work on: run pnpm ingest first");
    // --local fetches nothing: the previous snapshot goes straight to applyConfig.
    snapshot =
      args.only === null
        ? previous
        : await ONLY_RUNNERS[args.only]({
            previous,
            configs: competitions,
            ids: args.competitions,
            now,
            highlightFile,
          });
  } else {
    const resolver = createTeamResolver(teamsFile.teams);
    const results: CompetitionResult[] = [];
    for (const config of competitions) {
      const named = args.competitions?.includes(config.id) ?? false;
      const wanted = args.competitions === null || named;
      // An idle Tier N competition fetched recently is carried over, unless named.
      const fresh =
        !named &&
        config.card !== false &&
        isNationalFresh(
          config.tier,
          config.id,
          previous,
          now,
          competitionsFile.national_refetch_days,
        );
      if (wanted && fresh) {
        console.log(
          `${config.id}: idle national competition, fetched less than ${competitionsFile.national_refetch_days} days ago: kept`,
        );
        results.push({ kind: "kept", competitionId: config.id });
      } else if (wanted) {
        results.push(
          await fetchOne(
            config,
            previous,
            now,
            futureDays,
            windows,
            resolver,
            competitionsFile.competitions,
            teamsFile.teams,
            args.fullHistory,
          ),
        );
      } else if (previous?.competitions.some((c) => c.id === config.id)) {
        results.push({ kind: "kept", competitionId: config.id });
      }
    }
    const merged = mergeWithPrevious(previous, results, {
      now,
      favourites: teamsFile.favourites,
      follow: teamsFile.follow,
    });
    for (const outcome of merged.outcomes) logOutcome(outcome);
    logBackfillProgress();
    recordCollisions(resolver.collisions);
    snapshot = merged.snapshot;
    // Only a full fetch refreshes the videos; `--competitions` alone fetches ESPN only.
    if (args.competitions === null) await refreshHighlights(highlightFile, null, now);
  }

  const store = readHighlightStore();
  const aliases: Record<string, string[]> = {};
  for (const [slug, team] of Object.entries(teamsFile.teams)) aliases[slug] = team.aliases;

  const applied = applyConfig(snapshot, {
    competitions: competitionsFile.competitions,
    favourites: teamsFile.favourites,
    follow: teamsFile.follow,
    nationalFavourites: teamsFile.national_favourites,
    nationalFollow: teamsFile.national_follow,
    nationalFlags: loadNationalTeams().flags,
    tv,
    countries: teamsFile.countries,
    colours: teamsFile.colours,
    nameFixes: teamsFile.name_fixes,
    namesPt: teamsFile.names_pt,
    highlights:
      store === null
        ? null
        : {
            videos: store.videos,
            channels: highlightFile.channels,
            aliases,
            maxHours: highlightFile.max_hours_after_kickoff,
            overrides: loadHighlightOverrides().overrides,
          },
    reportMissing: args.local,
  });
  if (applied.highlightReport !== null) logHighlightReport(applied.highlightReport);
  for (const id of applied.dropped) console.log(`${id}: no longer in config, dropped`);
  for (const id of applied.notInSnapshot) {
    console.log(`${id}: not in the snapshot, fetch it with pnpm ingest --competitions ${id}`);
  }
  for (const id of applied.teamsWithoutCountry) {
    console.log(`${id}: no country for its flag, add it under countries: in config/teams.yaml`);
  }
  for (const name of applied.nationalWithoutFlag) {
    console.warn(
      `national team without a flag: ${name}, add its code under flags: in config/national-teams.yaml`,
    );
  }
  snapshot = applied.snapshot;

  if (snapshot.competitions.length === 0) {
    return fail("every competition failed and there is no previous data: nothing written");
  }

  // Arrows, in two steps on every run (even --local, even carried-over competitions): first the
  // fallback, results taken out and re-sorted, from the final snapshot; then ESPN's own stored
  // positions override it wherever the history reaches back movement_days.
  // Every mode records, so no run leaves a gap.
  snapshot = withMovement(snapshot, now, windows.movementDays);
  const history = readStandingsHistory();
  snapshot = {
    ...snapshot,
    standings: withHistoryPositions(
      snapshot.standings,
      history,
      new Date(now.getTime() - windows.movementDays * DAY_MS),
    ),
  };
  const recorded = recordStandings(history, snapshot.standings, now);
  mkdirSync(dirname(HISTORY_PATH), { recursive: true });
  writeFileSync(HISTORY_PATH, `${JSON.stringify(recorded, null, 2)}\n`);
  console.log(`wrote state/standings-history.json: ${Object.keys(recorded.tables).length} tables`);

  // Every run, even --local with nothing due, stamps checkedUtc; generatedUtc moves only on a data change.
  snapshot = stampSnapshot(snapshot, previous, now);
  mkdirSync(dirname(SNAPSHOT_PATH), { recursive: true });
  writeFileSync(SNAPSHOT_PATH, `${JSON.stringify(snapshot, null, 2)}\n`);
  console.log(
    `wrote public/data/dashboard.json: ${snapshot.competitions.length} competitions, ` +
      `${snapshot.matches.length} matches, ${snapshot.standings.length} table rows, ` +
      `${snapshot.teams.length} teams`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
