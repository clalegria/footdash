/**
 * Probes API-Football (api-sports.io free plan: 100 requests/day, reset 00:00 UTC).
 *
 * Budget-aware: /status (free) shows the day's usage; one /leagues?current=true
 * call lists every league with its current season and coverage flags; then one
 * /fixtures call per gap competition answers the big question from CLAUDE.md
 * §3.2: can the free plan read the CURRENT season? Stops if the day's remaining
 * requests drop below the reserve.
 */
import { z } from "zod";
import type { CompetitionConfig } from "../lib/config.js";
import { type HttpResult, httpGet, parseJson } from "./http.js";
import { fail, ok, type ProviderResult, type ProviderSection, skip } from "./report.js";
import { type DateWindow, isoDay } from "./window.js";

const BASE = "https://v3.football.api-sports.io";
/** CLAUDE.md §3.2: hard-stop at 90 used, i.e. keep 10 in reserve. */
const RESERVE = 10;

/** API-Football reports problems in `errors`: [] when fine, an object when not. */
const errorsSchema = z.union([z.array(z.unknown()), z.record(z.string(), z.unknown())]);

const statusSchema = z.object({
  errors: errorsSchema,
  response: z.union([
    z.array(z.unknown()),
    z.object({
      subscription: z.object({ plan: z.string() }),
      requests: z.object({ current: z.number(), limit_day: z.number() }),
    }),
  ]),
});

const leaguesSchema = z.object({
  errors: errorsSchema,
  response: z.array(
    z.object({
      league: z.object({ id: z.number(), name: z.string(), type: z.string() }),
      country: z.object({ name: z.string() }),
      seasons: z.array(
        z.object({
          year: z.number(),
          current: z.boolean(),
          coverage: z.object({
            standings: z.boolean(),
            top_scorers: z.boolean(),
            top_assists: z.boolean(),
          }),
        }),
      ),
    }),
  ),
});

const fixturesSchema = z.object({ errors: errorsSchema, response: z.array(z.unknown()) });

type League = z.infer<typeof leaguesSchema>["response"][number];

export const API_FOOTBALL_COLUMNS = [
  "league id",
  "fixtures",
  "standings",
  "top scorers",
  "top assists",
];

function errorText(errors: z.infer<typeof errorsSchema>): string | undefined {
  if (Array.isArray(errors)) return errors.length === 0 ? undefined : JSON.stringify(errors);
  const values = Object.values(errors);
  return values.length === 0 ? undefined : values.map(String).join("; ");
}

/** Lowercase, accents stripped, only letters and digits: "Taça de Portugal" → "tacadeportugal". */
export function normalizeName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/** Leagues in the given country whose name contains the search text (both normalized). */
export function findLeagues(
  leagues: League[],
  search: { name: string; country: string },
): League[] {
  const name = normalizeName(search.name);
  const country = normalizeName(search.country);
  return leagues.filter(
    (l) => normalizeName(l.country.name) === country && normalizeName(l.league.name).includes(name),
  );
}

export async function probeApiFootball(
  competitions: CompetitionConfig[],
  window: DateWindow,
  key: string | undefined,
): Promise<ProviderSection> {
  const wanted = competitions.filter(
    (c) => c.providers.apiFootball !== undefined || c.apiFootballSearch !== undefined,
  );
  const section: ProviderSection = {
    provider: "API-Football (api-sports.io free plan)",
    columns: API_FOOTBALL_COLUMNS,
    results: [],
    requests: 0,
    notes: [],
  };
  if (key === undefined || key === "") {
    section.skipped = "API_FOOTBALL_KEY is not set in .env.";
    return section;
  }
  const headers = { "x-apisports-key": key };
  let remaining = Number.POSITIVE_INFINITY;

  async function get<T>(path: string, schema: z.ZodType<T>, counts = true) {
    if (counts && remaining < RESERVE) {
      return { ok: false, error: "daily budget reserve reached" } as const;
    }
    const response: HttpResult = await httpGet(`${BASE}${path}`, headers);
    if (counts) section.requests += 1;
    if (response.ok) {
      const header = response.headers.get("x-ratelimit-requests-remaining");
      if (header !== null) remaining = Number(header);
    }
    const parsed = parseJson(response);
    if (!parsed.ok) return parsed;
    const result = schema.safeParse(parsed.json);
    return result.success
      ? ({ ok: true, data: result.data } as const)
      : ({ ok: false, error: "unexpected shape" } as const);
  }

  // /status does not count against the daily quota.
  const status = await get("/status", statusSchema, false);
  if (status.ok && !Array.isArray(status.data.response)) {
    const { subscription, requests } = status.data.response;
    section.notes.push(
      `Plan: ${subscription.plan}; used today before this probe: ${requests.current}/${requests.limit_day}.`,
    );
    remaining = requests.limit_day - requests.current;
  } else if (status.ok) {
    section.notes.push(`/status: ${errorText(status.data.errors) ?? "empty response"}`);
  } else {
    section.notes.push(`/status failed: ${status.error}`);
  }

  console.log("  api-football /leagues?current=true");
  const leagues = await get("/leagues?current=true", leaguesSchema);
  if (!leagues.ok || errorText(leagues.data.errors) !== undefined) {
    section.skipped = `/leagues failed: ${leagues.ok ? errorText(leagues.data.errors) : leagues.error}`;
    return section;
  }
  const all = leagues.data.response;

  for (const competition of wanted) {
    const result: ProviderResult = {
      competitionId: competition.id,
      competitionName: competition.name,
      tier: competition.tier,
      checks: {},
    };
    section.results.push(result);

    const configuredId = competition.providers.apiFootball;
    let matches: League[] = [];
    if (typeof configuredId === "number") {
      matches = all.filter((l) => l.league.id === configuredId);
    } else if (competition.apiFootballSearch !== undefined) {
      matches = findLeagues(all, competition.apiFootballSearch);
    }
    const league = matches[0];
    if (matches.length !== 1 || league === undefined) {
      const candidates = matches.map((l) => `${l.league.id} ${l.league.name}`).join(", ");
      result.checks["league id"] =
        matches.length === 0 ? fail("not found") : fail(`ambiguous: ${candidates}`);
      for (const column of API_FOOTBALL_COLUMNS.slice(1)) result.checks[column] = skip("no league");
      continue;
    }

    const season = league.seasons.find((s) => s.current) ?? league.seasons[0];
    result.season = season === undefined ? undefined : String(season.year);
    result.checks["league id"] = ok(league.league.id, league.league.name);
    result.checks.standings = season?.coverage.standings ? ok(1, "flag") : skip("not covered");
    result.checks["top scorers"] = season?.coverage.top_scorers
      ? ok(1, "flag")
      : skip("not covered");
    result.checks["top assists"] = season?.coverage.top_assists
      ? ok(1, "flag")
      : skip("not covered");
    if (season === undefined) {
      result.checks.fixtures = fail("no season listed");
      continue;
    }

    console.log(`  api-football fixtures ${league.league.id} ${season.year}`);
    const range = `from=${isoDay(window.from)}&to=${isoDay(window.to)}`;
    const fixtures = await get(
      `/fixtures?league=${league.league.id}&season=${season.year}&${range}`,
      fixturesSchema,
    );
    if (!fixtures.ok) {
      result.checks.fixtures = fail(fixtures.error);
    } else {
      const error = errorText(fixtures.data.errors);
      result.checks.fixtures =
        error === undefined ? ok(fixtures.data.response.length) : fail(error);
    }
  }

  section.notes.push(
    `Requests remaining today after the probe: ${Number.isFinite(remaining) ? remaining : "unknown"}.`,
    "standings / top scorers / top assists show the coverage flags from /leagues, not a fetched table.",
  );
  return section;
}
