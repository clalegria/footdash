/**
 * The live check: the one place the browser calls a provider. It asks ESPN's keyless site API
 * about matches in play (or that should be over, but the hourly snapshot has not caught up)
 * and gives back updates in the canonical model, which `applyLiveCheck` lays over the
 * snapshot. Never throws: a failed request just means no update. docs/sources.md has the quirks.
 */
import { normalizeSummaryGoals } from "../../scripts/ingest/providers/espn/normalize.js";
import type { Competition, Match, Snapshot } from "../model.js";
import { espnDay, parseScoreboard, type ScoreboardEntry, updateFromEntry } from "./parse.js";
import type { LiveCheck, LiveUpdate } from "./types.js";

export type { LiveCheck, LiveUpdate } from "./types.js";

const ESPN_SOCCER = "https://site.api.espn.com/apis/site/v2/sports/soccer";
const STORAGE_KEY = "footdash-live-check";
const HOUR_MS = 60 * 60 * 1000;
/** A kicked-off match older than this is not asked about: it is long over. */
const TARGET_WINDOW_MS = 12 * HOUR_MS;
/** A stored check younger than this is reused instead of asking ESPN again. */
const RECENT_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 10_000;

/** Every match of the snapshot, the week's and the phases', once each (by id). */
export function allMatches(snapshot: Snapshot): Match[] {
  const byId = new Map<string, Match>();
  for (const match of [...snapshot.matches, ...snapshot.phases.flatMap((p) => p.matches)]) {
    if (!byId.has(match.id)) byId.set(match.id, match);
  }
  return [...byId.values()];
}

/**
 * Matches worth asking about: from ESPN, in a competition with ESPN slugs, still SCHEDULED or
 * LIVE in the snapshot, kicked off already and less than 12 hours ago.
 */
export function liveTargets(snapshot: Snapshot, now: Date): Match[] {
  const withEspn = new Set(
    snapshot.competitions.filter((c) => c.espn !== undefined).map((c) => c.id),
  );
  return allMatches(snapshot).filter((match) => {
    if (match.source !== "espn" || !withEspn.has(match.competitionId)) return false;
    if (match.status !== "SCHEDULED" && match.status !== "LIVE") return false;
    const age = now.getTime() - Date.parse(match.kickoffUtc);
    return age >= 0 && age < TARGET_WINDOW_MS;
  });
}

function isLiveCheck(value: unknown): value is LiveCheck {
  if (typeof value !== "object" || value === null) return false;
  const check = value as Record<string, unknown>;
  return (
    typeof check.checkedUtc === "string" &&
    typeof check.snapshotUtc === "string" &&
    typeof check.failed === "boolean" &&
    typeof check.updates === "object" &&
    check.updates !== null &&
    !Array.isArray(check.updates)
  );
}

/** The stored check if it is under 5 minutes old and was made for this snapshot, else null. */
export function readRecentLiveCheck(snapshot: Snapshot, now: Date): LiveCheck | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return null;
    const stored: unknown = JSON.parse(raw);
    if (!isLiveCheck(stored)) return null;
    if (stored.snapshotUtc !== snapshot.generatedUtc) return null;
    const age = now.getTime() - Date.parse(stored.checkedUtc);
    return age >= 0 && age < RECENT_MS ? stored : null;
  } catch {
    return null;
  }
}

function storeLiveCheck(check: LiveCheck): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(check));
  } catch {
    // Private mode or a full disk: the check still works, it is just not reused.
  }
}

/** The JSON of a URL, or null on any failure (network, HTTP error, bad JSON, over 10 s). */
async function fetchJson(url: string): Promise<unknown> {
  // AbortSignal.timeout is too new for Chrome 87 (the TV), so the timer is by hand.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, { cache: "no-store", signal: controller.signal });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** One scoreboard day of one league: its events by ESPN event id, or null if it failed. */
async function fetchScoreboard(
  slug: string,
  day: string,
): Promise<Map<string, ScoreboardEntry> | null> {
  const json = await fetchJson(`${ESPN_SOCCER}/${slug}/scoreboard?dates=${day}&limit=1000`);
  return json === null ? null : parseScoreboard(json);
}

/**
 * Adds the assists to a match that has goals: one summary request. A summary that fails or
 * whose goals do not add up leaves the update with the scoreboard's scorers.
 */
async function addAssists(target: Match, update: LiveUpdate, slug: string): Promise<void> {
  if (update.score === undefined) return;
  const json = await fetchJson(
    `${ESPN_SOCCER}/${slug}/summary?event=${target.id.replace("espn-", "")}`,
  );
  if (json === null) return;
  const goals = normalizeSummaryGoals(json, { ...target, score: update.score });
  if (!goals.ok) return;
  update.goals = goals.data;
  update.goalDetail = "full";
}

/** Asks ESPN about `liveTargets`. Never rejects; the result is also stored for 5 minutes' reuse. */
export async function runLiveCheck(snapshot: Snapshot, now: Date): Promise<LiveCheck> {
  const checkedUtc = now.toISOString();
  const competitions = new Map<string, Competition>(snapshot.competitions.map((c) => [c.id, c]));
  const targets = liveTargets(snapshot, now);

  // One scoreboard request per league and day, however many targets share it.
  const requests = new Map<string, { slug: string; day: string }>();
  for (const target of targets) {
    const day = espnDay(target.kickoffUtc);
    for (const slug of competitions.get(target.competitionId)?.espn?.slugs ?? []) {
      requests.set(`${slug}|${day}`, { slug, day });
    }
  }
  const boards = await Promise.all(
    [...requests.values()].map(async ({ slug, day }) => ({
      slug,
      board: await fetchScoreboard(slug, day),
    })),
  );

  // The event of each target, with the league whose scoreboard returned it.
  const found = new Map<string, { slug: string; entry: ScoreboardEntry }>();
  for (const { slug, board } of boards) {
    if (board === null) continue;
    for (const [eventId, entry] of board) {
      if (!found.has(`espn-${eventId}`)) found.set(`espn-${eventId}`, { slug, entry });
    }
  }

  const updates: Record<string, LiveUpdate> = {};
  const withGoals: { target: Match; slug: string }[] = [];
  for (const target of targets) {
    const hit = found.get(target.id);
    if (hit === undefined) continue;
    const update = updateFromEntry(hit.entry, checkedUtc);
    if (update === null) continue;
    updates[target.id] = update;
    const goalCount = (update.score?.home ?? 0) + (update.score?.away ?? 0);
    if (goalCount > 0 && competitions.get(target.competitionId)?.espn?.assists === true) {
      withGoals.push({ target, slug: hit.slug });
    }
  }

  // The summaries run together; each one edits its own update.
  await Promise.all(
    withGoals.map(async ({ target, slug }) => {
      const update = updates[target.id];
      if (update !== undefined) await addAssists(target, update, slug);
    }),
  );

  const check: LiveCheck = {
    checkedUtc,
    snapshotUtc: snapshot.generatedUtc,
    updates,
    failed: boards.length > 0 && boards.every(({ board }) => board === null),
  };
  // A check that failed outright is not kept, so the next reload tries again at once.
  if (!check.failed) storeLiveCheck(check);
  return check;
}

/** One match with its update laid over it; a match the snapshot already has settled stays as it is. */
function withUpdate(match: Match, check: LiveCheck): Match {
  const update = check.updates[match.id];
  if (update === undefined) return match;
  if (match.status === "FINISHED" || match.status === "CANCELLED") return match;
  // The old clock goes in every case; the update's own comes back only while the match is live.
  const { liveClock: _old, ...rest } = match;
  const next: Match = { ...rest, status: update.status };
  if (update.score !== undefined) next.score = update.score;
  if (update.goals !== undefined) next.goals = update.goals;
  if (update.goalDetail !== undefined) next.goalDetail = update.goalDetail;
  if (update.redCards !== undefined) next.redCards = update.redCards;
  if (update.status === "LIVE" && update.liveClock !== undefined) next.liveClock = update.liveClock;
  return next;
}

/** A copy of the snapshot with each update applied to its match, in `matches` and in the phases. */
export function applyLiveCheck(snapshot: Snapshot, check: LiveCheck): Snapshot {
  return {
    ...snapshot,
    matches: snapshot.matches.map((match) => withUpdate(match, check)),
    phases: snapshot.phases.map((phase) => ({
      ...phase,
      matches: phase.matches.map((match) => withUpdate(match, check)),
    })),
  };
}
