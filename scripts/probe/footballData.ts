/**
 * Probes football-data.org v4 (free tier, header X-Auth-Token, 10 calls/min).
 * Per competition: standings (and whether `form` is filled), matches in the
 * window, scorers (and whether `assists` is filled). Plus one cross-competition
 * /matches call to learn the longest date range it accepts.
 */
import { z } from "zod";
import type { CompetitionConfig } from "../lib/config.js";
import { httpGet, parseJson, sleep } from "./http.js";
import { fail, ok, type ProviderResult, type ProviderSection, skip } from "./report.js";
import { type DateWindow, isoDay } from "./window.js";

const BASE = "https://api.football-data.org/v4";
/** CLAUDE.md §5.3: at least 6.5 s between calls keeps us under 10/min. */
const GAP_MS = 6_500;

const seasonSchema = z.object({ startDate: z.string(), endDate: z.string() });

const standingsSchema = z.object({
  season: seasonSchema,
  standings: z.array(
    z.object({
      type: z.string(),
      table: z.array(z.object({ position: z.number(), form: z.string().nullable().optional() })),
    }),
  ),
});

const matchesSchema = z.object({
  matches: z.array(z.object({ id: z.number(), utcDate: z.string(), status: z.string() })),
});

const scorersSchema = z.object({
  scorers: z.array(z.object({ goals: z.number().nullable(), assists: z.number().nullable() })),
});

export const FOOTBALL_DATA_COLUMNS = ["fixtures", "standings", "form", "scorers", "assists"];

function seasonLabel(season: z.infer<typeof seasonSchema>): string {
  const start = season.startDate.slice(0, 4);
  const end = season.endDate.slice(0, 4);
  return start === end ? start : `${start}-${end.slice(2)}`;
}

export async function probeFootballData(
  competitions: CompetitionConfig[],
  window: DateWindow,
  token: string | undefined,
): Promise<ProviderSection> {
  const covered = competitions.filter((c) => c.providers.footballData !== undefined);
  const section: ProviderSection = {
    provider: "football-data.org (free tier)",
    columns: FOOTBALL_DATA_COLUMNS,
    results: [],
    requests: 0,
    notes: [],
  };
  if (token === undefined || token === "") {
    section.skipped = "FOOTBALL_DATA_TOKEN is not set in .env.";
    return section;
  }
  const headers = { "X-Auth-Token": token };

  async function get<T>(path: string, schema: z.ZodType<T>) {
    section.requests += 1;
    const parsed = parseJson(await httpGet(`${BASE}${path}`, headers));
    await sleep(GAP_MS);
    if (!parsed.ok) return parsed;
    const result = schema.safeParse(parsed.json);
    return result.success
      ? ({ ok: true, data: result.data } as const)
      : ({ ok: false, error: "unexpected shape" } as const);
  }

  for (const competition of covered) {
    const code = competition.providers.footballData;
    console.log(`  football-data ${code}`);
    const result: ProviderResult = {
      competitionId: competition.id,
      competitionName: competition.name,
      tier: competition.tier,
      checks: {},
    };
    section.results.push(result);

    const standings = await get(`/competitions/${code}/standings`, standingsSchema);
    if (standings.ok) {
      result.season = seasonLabel(standings.data.season);
      const total = standings.data.standings.filter((s) => s.type === "TOTAL");
      const rows = total.flatMap((s) => s.table);
      result.checks.standings = ok(
        rows.length,
        total.length > 1 ? `${total.length} groups` : undefined,
      );
      result.checks.form = ok(rows.filter((row) => row.form != null && row.form !== "").length);
    } else {
      result.checks.standings = fail(standings.error);
      result.checks.form = skip("no standings");
    }

    const range = `dateFrom=${isoDay(window.from)}&dateTo=${isoDay(window.to)}`;
    const matches = await get(`/competitions/${code}/matches?${range}`, matchesSchema);
    if (matches.ok) {
      const played = matches.data.matches.filter((m) => m.status === "FINISHED").length;
      result.checks.fixtures = ok(matches.data.matches.length, `${played} played`);
    } else {
      result.checks.fixtures = fail(matches.error);
    }

    const scorers = await get(`/competitions/${code}/scorers?limit=15`, scorersSchema);
    if (scorers.ok) {
      result.checks.scorers = ok(scorers.data.scorers.length);
      result.checks.assists = ok(scorers.data.scorers.filter((s) => s.assists !== null).length);
    } else {
      result.checks.scorers = fail(scorers.error);
      result.checks.assists = skip("no scorers");
    }
  }

  // How long a date range does the all-competitions /matches endpoint accept?
  const codes = covered.map((c) => c.providers.footballData).join(",");
  for (const days of [14, 10, 7]) {
    const to = new Date(window.from.getTime() + days * 24 * 60 * 60 * 1000);
    const response = await get(
      `/matches?competitions=${codes}&dateFrom=${isoDay(window.from)}&dateTo=${isoDay(to)}`,
      matchesSchema,
    );
    if (response.ok) {
      section.notes.push(`/matches across all competitions accepts a ${days}-day range.`);
      break;
    }
    section.notes.push(`/matches with a ${days}-day range failed: ${response.error.slice(0, 120)}`);
  }
  section.notes.push(
    "form = standing rows with a non-empty `form`; assists = top-15 scorers whose `assists` is not null (assists among top scorers, not a top-assists list).",
  );
  return section;
}
