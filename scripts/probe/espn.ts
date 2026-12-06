/**
 * Probes ESPN's unofficial site API (no key). Per competition:
 *   fixtures  – scoreboard, one call per month the window touches
 *   standings – /standings
 *   goals / assists – /statistics (top-50 leaderboards)
 */
import { z } from "zod";
import type { CompetitionConfig } from "../lib/config.js";
import { httpGet, parseJson, sleep } from "./http.js";
import { type Check, fail, ok, type ProviderResult, type ProviderSection, skip } from "./report.js";
import { type DateWindow, isInWindow, monthsCovering } from "./window.js";

const SITE = "https://site.api.espn.com/apis/site/v2/sports/soccer";
const STANDINGS = "https://site.api.espn.com/apis/v2/sports/soccer";
/** Politeness gap between calls; ESPN publishes no limit. */
const GAP_MS = 300;

const scoreboardSchema = z.object({
  leagues: z
    .array(z.object({ slug: z.string(), season: z.object({ displayName: z.string() }).optional() }))
    .default([]),
  events: z
    .array(
      z.object({
        id: z.string(),
        date: z.string(),
        status: z.object({ type: z.object({ completed: z.boolean() }) }),
      }),
    )
    .default([]),
});

const standingsSchema = z.object({
  children: z
    .array(z.object({ name: z.string(), standings: z.object({ entries: z.array(z.unknown()) }) }))
    .default([]),
});

const statisticsSchema = z.object({
  stats: z
    .array(z.object({ name: z.string(), leaders: z.array(z.unknown()).default([]) }))
    .default([]),
});

export const ESPN_COLUMNS = ["fixtures", "standings", "goals", "assists"];

async function getValidated<T>(
  url: string,
  schema: z.ZodType<T>,
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  const parsed = parseJson(await httpGet(url));
  await sleep(GAP_MS);
  if (!parsed.ok) return parsed;
  const result = schema.safeParse(parsed.json);
  if (!result.success) return { ok: false, error: "unexpected shape" };
  return { ok: true, data: result.data };
}

export async function probeEspn(
  competitions: CompetitionConfig[],
  window: DateWindow,
): Promise<ProviderSection> {
  const results: ProviderResult[] = [];
  let requests = 0;

  for (const competition of competitions) {
    const slug = competition.providers.espn;
    const result: ProviderResult = {
      competitionId: competition.id,
      competitionName: competition.name,
      tier: competition.tier,
      checks: {},
    };
    results.push(result);
    if (slug === undefined) {
      for (const column of ESPN_COLUMNS) result.checks[column] = skip("no slug");
      continue;
    }
    console.log(`  espn ${slug}`);

    // Fixtures: the slug is valid when ESPN echoes it back in `leagues`, even
    // if the competition has no matches this month.
    let inWindow = 0;
    let finished = 0;
    let fixturesCheck: Check | undefined;
    for (const month of monthsCovering(window)) {
      requests += 1;
      const response = await getValidated(
        `${SITE}/${slug}/scoreboard?dates=${month}&limit=1000`,
        scoreboardSchema,
      );
      if (!response.ok) {
        fixturesCheck = fail(response.error);
        break;
      }
      const league = response.data.leagues[0];
      if (league === undefined) {
        fixturesCheck = fail("unknown slug");
        break;
      }
      result.season ??= league.season?.displayName;
      for (const event of response.data.events) {
        if (isInWindow(event.date, window)) {
          inWindow += 1;
          if (event.status.type.completed) finished += 1;
        }
      }
    }
    result.checks.fixtures = fixturesCheck ?? ok(inWindow, `${finished} played`);
    if (fixturesCheck !== undefined) {
      // A bad slug fails everything else too; don't spend calls proving it.
      for (const column of ["standings", "goals", "assists"])
        result.checks[column] = skip("slug failed");
      continue;
    }

    requests += 1;
    const standings = await getValidated(`${STANDINGS}/${slug}/standings`, standingsSchema);
    if (standings.ok) {
      const rows = standings.data.children.reduce(
        (sum, group) => sum + group.standings.entries.length,
        0,
      );
      const groups = standings.data.children.length;
      result.checks.standings = ok(rows, groups > 1 ? `${groups} groups` : undefined);
    } else {
      result.checks.standings = fail(standings.error);
    }

    requests += 1;
    const statistics = await getValidated(`${SITE}/${slug}/statistics`, statisticsSchema);
    if (statistics.ok) {
      const leaders = (name: string) =>
        statistics.data.stats.find((stat) => stat.name === name)?.leaders.length ?? 0;
      result.checks.goals = ok(leaders("goalsLeaders"));
      result.checks.assists = ok(leaders("assistsLeaders"));
    } else {
      result.checks.goals = fail(statistics.error);
      result.checks.assists = fail(statistics.error);
    }
  }

  return {
    provider: "ESPN site API (unofficial, no key)",
    columns: ESPN_COLUMNS,
    results,
    requests,
    notes: [
      "fixtures = matches in the window (played count in brackets); 0 with a season shown means the slug works but the competition is idle.",
      "Scoreboard `dates=YYYYMMDD-YYYYMMDD` returns HTTP 400 as of Nov 2026; whole months (`dates=YYYYMM`) and single days work.",
      "goals/assists = length of the /statistics top-N leaderboards.",
    ],
  };
}
