/**
 * CLI for the hourly GitHub Actions job: prints what is due and, when GITHUB_OUTPUT
 * is set, writes `competitions=` and `highlights=` for later steps. Reads the
 * committed snapshot and config only; never touches the network.
 */
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseSnapshot } from "../ingest/snapshotSchema.js";
import { loadCompetitions, loadHighlightChannels, loadTeams } from "../lib/config.js";
import { planRun, type RunPlan } from "./plan.js";

const ROOT = join(import.meta.dirname, "..", "..");
const SNAPSHOT_PATH = join(ROOT, "public", "data", "dashboard.json");

function readPlan(): RunPlan {
  const snapshot = existsSync(SNAPSHOT_PATH)
    ? parseSnapshot(readFileSync(SNAPSHOT_PATH, "utf8"))
    : null;
  if (snapshot === null) {
    // The daily full run rebuilds the snapshot.
    console.warn("dashboard.json is missing or unreadable: nothing planned");
    return { competitions: [], highlights: false, reasons: [] };
  }

  const teams = loadTeams();
  const channels = loadHighlightChannels().channels;
  return planRun({
    matches: snapshot.matches,
    priorityTeams: [...new Set([...teams.favourites, ...teams.follow])],
    highlightCompetitions: [...new Set(channels.flatMap((channel) => channel.competitions))],
    // Same rule as `pnpm ingest --competitions`: every competition except Tier N.
    configuredCompetitions: loadCompetitions()
      .competitions.filter((c) => c.tier !== "N")
      .map((c) => c.id),
    snapshotCompetitions: snapshot.competitions.map((c) => c.id),
    now: new Date(),
  });
}

const plan = readPlan();

if (plan.reasons.length === 0) console.log("nothing due");
for (const reason of plan.reasons) console.log(reason);
console.log(`competitions=${plan.competitions.join(",")}`);
console.log(`highlights=${plan.highlights}`);

const outputFile = process.env.GITHUB_OUTPUT;
if (outputFile) {
  appendFileSync(
    outputFile,
    `competitions=${plan.competitions.join(",")}\nhighlights=${plan.highlights}\n`,
  );
}
