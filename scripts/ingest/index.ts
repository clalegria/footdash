/**
 * `pnpm ingest`: fetches the Tier A and B competitions from ESPN and writes
 * public/data/dashboard.json (the Snapshot in src/model.ts).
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
  loadBroadcastersAbroad,
  loadBroadcastersPt,
  loadCompetitions,
  loadTeams,
  loadTvOverrides,
} from "../lib/config.js";
import { buildCompetitionData } from "./build.js";
import { applyFetchedGoals, planGoalDetails } from "./goals.js";
import { mergeWithPrevious, type Outcome } from "./merge.js";
import { fetchEspnCompetition, fetchEspnGoalDetails } from "./providers/espn/index.js";
import { parseSnapshot } from "./snapshotSchema.js";
import { createTeamResolver } from "./teamIdentity.js";
import { applyTv } from "./tv.js";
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
  } else if (outcome.kind === "stale") {
    console.warn(
      `${outcome.competitionId}: STALE, kept data from ${outcome.lastSuccessUtc} (${outcome.reason})`,
    );
  } else {
    console.error(`${outcome.competitionId}: FAILED, no previous data (${outcome.reason})`);
  }
}

async function main(): Promise<void> {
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
  const resolver = createTeamResolver(teamsFile.teams);
  const tv = {
    pt: loadBroadcastersPt(),
    abroad: loadBroadcastersAbroad(),
    overrides: loadTvOverrides(),
  };
  const previous = readPreviousSnapshot();

  const results: CompetitionResult[] = [];
  for (const config of competitions) {
    console.log(`fetching ${config.id} (${config.providers.espn ?? "no slug"})`);
    try {
      const fetched = await fetchEspnCompetition(config, now, futureDays, resolver);
      if (fetched.ok) {
        const data = buildCompetitionData(config, fetched.data, now, windows);
        if (config.providers.espn !== undefined) {
          data.matches = await addGoalDetails(
            config.providers.espn,
            config.id,
            data.matches,
            previous,
          );
        }
        results.push({ ok: true, competitionId: config.id, data });
      } else {
        results.push({ ok: false, competitionId: config.id, error: fetched.error });
      }
    } catch (error) {
      // A bug in one competition's code must not lose the others' data.
      const message = error instanceof Error ? error.message : String(error);
      results.push({ ok: false, competitionId: config.id, error: `unexpected: ${message}` });
    }
  }

  const { snapshot, outcomes } = mergeWithPrevious(previous, results, {
    now,
    provider: "espn",
    favourites: teamsFile.favourites,
    follow: teamsFile.follow,
  });
  for (const outcome of outcomes) logOutcome(outcome);
  recordCollisions(resolver.collisions);

  // TV is resolved on every match, carried-over ones too, so a config edit shows next run.
  snapshot.matches = snapshot.matches.map((match) => applyTv(match, tv));

  if (snapshot.competitions.length === 0) {
    console.error("every competition failed and there is no previous data: nothing written");
    process.exitCode = 1;
    return;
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
