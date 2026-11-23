/**
 * `pnpm ingest`: fetches the Tier A and B competitions from ESPN and writes
 * public/data/dashboard.json (the Snapshot in src/model.ts).
 *
 * Modes (args.ts): no flags = full fetch; `--local` = no network, re-apply config to the
 * previous snapshot; `--competitions a,b` = fetch only those, carry the rest over;
 * `--only goals` = fetch one kind of data on the previous snapshot. Every mode ends in
 * applyConfig (local.ts), the one place that applies config.
 *
 * This is the only ingest file that reads or writes files and reads the clock;
 * everything it calls is pure, except the ESPN provider, which does the fetching.
 * Each competition is fetched as a unit: if any call fails, its previous data is
 * kept and marked stale.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Match, Snapshot } from "../../src/model.js";
import {
  type CompetitionConfig,
  loadBroadcastersAbroad,
  loadBroadcastersPt,
  loadCompetitions,
  loadTeams,
  loadTvOverrides,
} from "../lib/config.js";
import { type OnlyKind, parseArgs, unknownIds } from "./args.js";
import { buildCompetitionData, type Windows } from "./build.js";
import { applyFetchedGoals, planGoalDetails } from "./goals.js";
import { applyConfig } from "./local.js";
import { mergeWithPrevious, type Outcome } from "./merge.js";
import { fetchEspnCompetition, fetchEspnGoalDetails } from "./providers/espn/index.js";
import { parseSnapshot } from "./snapshotSchema.js";
import { createTeamResolver, type TeamResolver } from "./teamIdentity.js";
import type { TvConfig } from "./tv.js";
import type { CompetitionResult } from "./types.js";

const ROOT = join(import.meta.dirname, "..", "..");
const SNAPSHOT_PATH = join(ROOT, "public", "data", "dashboard.json");
const UNMATCHED_PATH = join(ROOT, "docs", "unmatched-teams.md");
const UNMATCHED_HEADER =
  "# Unmatched teams\n\nTeams whose slug clashed with another team. Map them in config/teams.yaml.\n\n";

function readPreviousSnapshot(): Snapshot | null {
  if (!existsSync(SNAPSHOT_PATH)) return null;
  const previous = parseSnapshot(readFileSync(SNAPSHOT_PATH, "utf8"));
  if (previous === null) console.warn("previous dashboard.json is unreadable: ignoring it");
  return previous;
}

/**
 * Goals and assists for the finished matches of one competition. Summaries already
 * read in an earlier run are reused; a failed request leaves the scoreboard's scorers
 * in place and is tried again next run.
 */
async function addGoalDetails(
  slug: string,
  competitionId: string,
  matches: Match[],
  previous: Snapshot | null,
): Promise<Match[]> {
  const previousMatches = previous?.matches.filter((m) => m.competitionId === competitionId) ?? [];
  const plan = planGoalDetails(matches, previousMatches);
  const details = await fetchEspnGoalDetails(slug, plan.toFetch);
  console.log(
    `${competitionId}: goals fetched ${details.goals.size}, reused ${plan.reused}, failed ${details.failed}`,
  );
  return applyFetchedGoals(plan.matches, details.goals);
}

/** Adds each clash as one line, once: a rerun must not repeat lines. */
function recordCollisions(collisions: string[]): void {
  if (collisions.length === 0) return;
  if (!existsSync(UNMATCHED_PATH)) writeFileSync(UNMATCHED_PATH, UNMATCHED_HEADER);
  const existing = readFileSync(UNMATCHED_PATH, "utf8");
  for (const collision of collisions) {
    const line = `- ${collision}`;
    if (!existing.includes(line)) appendFileSync(UNMATCHED_PATH, `${line}\n`);
    console.warn(`team slug clash: ${collision}`);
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

/** Fetches and builds one competition. A failure is a value, never a crash. */
async function fetchOne(
  config: CompetitionConfig,
  previous: Snapshot | null,
  now: Date,
  futureDays: number,
  windows: Windows,
  resolver: TeamResolver,
): Promise<CompetitionResult> {
  console.log(`fetching ${config.id} (${config.providers.espn ?? "no slug"})`);
  try {
    const fetched = await fetchEspnCompetition(config, now, futureDays, resolver);
    if (!fetched.ok) return { kind: "failed", competitionId: config.id, error: fetched.error };
    const data = buildCompetitionData(config, fetched.data, now, windows);
    if (config.providers.espn !== undefined) {
      data.matches = await addGoalDetails(config.providers.espn, config.id, data.matches, previous);
    }
    return { kind: "ok", competitionId: config.id, data };
  } catch (error) {
    // A bug in one competition's code must not lose the others' data.
    const message = error instanceof Error ? error.message : String(error);
    return { kind: "failed", competitionId: config.id, error: `unexpected: ${message}` };
  }
}

/** What an `--only` run needs: the previous snapshot, the configs, the competitions to touch. */
type OnlyContext = {
  previous: Snapshot;
  configs: CompetitionConfig[];
  /** null = every competition in the snapshot. */
  ids: string[] | null;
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
    const withGoals = await addGoalDetails(slug, competition.id, matches, previous);
    for (const match of withGoals) updated.set(match.id, match);
  }
  return { ...previous, matches: previous.matches.map((m) => updated.get(m.id) ?? m) };
}

/**
 * One function per `--only` kind; the type makes the compiler ask for one when a kind is
 * added to ONLY_KINDS in args.ts.
 */
const ONLY_RUNNERS: Record<OnlyKind, (context: OnlyContext) => Promise<Snapshot>> = {
  goals: onlyGoals,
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
  };
  // Fetch far enough ahead for both windows.
  const futureDays = Math.max(windows.week.future, windows.active.future);

  const competitions = competitionsFile.competitions.filter(
    (c) => c.tier === "A" || c.tier === "B",
  );
  const unknown = unknownIds(
    args.competitions ?? [],
    competitions.map((c) => c.id),
  );
  if (unknown.length > 0) {
    return fail(`unknown competition: ${unknown.join(", ")} (not Tier A/B in competitions.yaml)`);
  }

  const tv: TvConfig = {
    pt: loadBroadcastersPt(),
    abroad: loadBroadcastersAbroad(),
    overrides: loadTvOverrides(),
  };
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
          });
  } else {
    const resolver = createTeamResolver(teamsFile.teams);
    const results: CompetitionResult[] = [];
    for (const config of competitions) {
      const wanted = args.competitions === null || args.competitions.includes(config.id);
      if (wanted) {
        results.push(await fetchOne(config, previous, now, futureDays, windows, resolver));
      } else if (previous?.competitions.some((c) => c.id === config.id)) {
        results.push({ kind: "kept", competitionId: config.id });
      }
    }
    const merged = mergeWithPrevious(previous, results, {
      now,
      provider: "espn",
      favourites: teamsFile.favourites,
      follow: teamsFile.follow,
    });
    for (const outcome of merged.outcomes) logOutcome(outcome);
    recordCollisions(resolver.collisions);
    snapshot = merged.snapshot;
  }

  const applied = applyConfig(snapshot, {
    competitions: competitionsFile.competitions,
    favourites: teamsFile.favourites,
    follow: teamsFile.follow,
    tv,
    reportMissing: args.local,
  });
  for (const id of applied.dropped) console.log(`${id}: no longer in config, dropped`);
  for (const id of applied.notInSnapshot) {
    console.log(`${id}: not in the snapshot, fetch it with pnpm ingest --competitions ${id}`);
  }
  snapshot = applied.snapshot;

  if (snapshot.competitions.length === 0) {
    return fail("every competition failed and there is no previous data: nothing written");
  }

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
