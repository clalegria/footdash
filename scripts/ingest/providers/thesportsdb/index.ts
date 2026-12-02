/**
 * TheSportsDB (free key `123`, no account): used only for the two Portuguese cups ESPN lacks
 * (Taça da Liga, Supertaça). Two calls per competition: the league (for its current season),
 * then that season's events. The free key allows about 30 requests a minute and answers
 * over it with a non-JSON Cloudflare page, so every call is followed by a long pause.
 * Every failure comes back as a value.
 */
import type { Team } from "../../../../src/model.js";
import type { CompetitionConfig, TeamsFile } from "../../../lib/config.js";
import { httpGet, parseJson, sleep } from "../../../probe/http.js";
import type { Parsed, ProviderCompetition } from "../../types.js";
import { normalizeLeague, normalizeSeasonEvents } from "./normalize.js";

const BASE = "https://www.thesportsdb.com/api/v1/json/123";
/** Gap after every call: 2.5 s keeps us near 24 requests a minute, under the ~30 limit. */
const GAP_MS = 2500;

async function getJson(url: string): Promise<Parsed<unknown>> {
  const parsed = parseJson(await httpGet(url));
  await sleep(GAP_MS);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  return { ok: true, data: parsed.json };
}

/**
 * Fetches one competition. `teams` is config/teams.yaml's teams and `known` the previous
 * snapshot's, to match team names; a name that matches nothing is added to `notes`
 * (one line each, for docs/unmatched-teams.md).
 */
export async function fetchTheSportsDbCompetition(
  config: CompetitionConfig,
  teams: TeamsFile["teams"],
  known: Team[],
  notes: string[],
): Promise<Parsed<ProviderCompetition>> {
  const leagueId = config.providers.thesportsdb;
  if (leagueId === undefined) return { ok: false, error: "no TheSportsDB league id in config" };
  if (config.round_sizes === undefined) return { ok: false, error: "no round_sizes in config" };

  const league = await getJson(`${BASE}/lookupleague.php?id=${leagueId}`);
  if (!league.ok) return { ok: false, error: `lookupleague: ${league.error}` };
  const season = normalizeLeague(league.data);
  if (!season.ok) return season;

  const events = await getJson(
    `${BASE}/eventsseason.php?id=${leagueId}&s=${encodeURIComponent(season.data)}`,
  );
  if (!events.ok) return { ok: false, error: `eventsseason ${season.data}: ${events.error}` };
  const normalized = normalizeSeasonEvents(events.data, season.data, {
    competitionId: config.id,
    roundSizes: config.round_sizes,
    teams,
    known,
  });
  if (!normalized.ok) return normalized;

  notes.push(...normalized.data.notes);
  return { ok: true, data: normalized.data.competition };
}
