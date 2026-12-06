import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import finished from "../../tests/fixtures/espn/por1-scoreboard-20261205-finished.json";
import halftime from "../../tests/fixtures/espn/por1-scoreboard-20261206-halftime.json";
import summaryFinished from "../../tests/fixtures/espn/por1-summary-401885377.json";
import summaryHalftime from "../../tests/fixtures/espn/por1-summary-401885378-halftime.json";
import type { Competition, Match, Phase, Snapshot } from "../model.js";
import {
  applyLiveCheck,
  type LiveCheck,
  liveTargets,
  readRecentLiveCheck,
  runLiveCheck,
} from "./index.js";

const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
// Rio Ave v Casa Pia, the real match in the halftime fixture.
const KICKOFF = "2026-12-06T15:30:00Z";
const NOW = new Date("2026-12-06T16:40:00Z");
// 23:50 on 5 December in New York (ESPN's day for it), 11 h 50 min before NOW.
const EARLY_NEW_YORK = "2026-12-06T04:50:00Z";
const GENERATED = "2026-12-06T12:00:00Z";

function competition(id: string, espn?: Competition["espn"]): Competition {
  return {
    id,
    name: id,
    tier: "A",
    type: "league",
    season: "2026-27",
    active: true,
    code: id.toUpperCase(),
    cutLines: [],
    defaultView: "main",
    ...(espn === undefined ? {} : { espn }),
  };
}

function matchOf(id: string, extra: Partial<Match> = {}): Match {
  return {
    id,
    competitionId: "liga-portugal",
    kickoffUtc: KICKOFF,
    status: "SCHEDULED",
    home: { id: "rio-ave", name: "Rio Ave" },
    away: { id: "casa-pia", name: "Casa Pia" },
    importance: 0,
    source: "espn",
    ...extra,
  };
}

function snapshotOf(
  matches: Match[],
  phases: Phase[] = [],
  extra: Partial<Snapshot> = {},
): Snapshot {
  return {
    generatedUtc: GENERATED,
    competitions: [
      competition("liga-portugal", { slugs: ["por.1"], assists: true }),
      competition("no-espn"),
    ],
    teams: [],
    standings: [],
    matches,
    phases,
    leaders: [],
    sources: [],
    favourites: [],
    follow: [],
    ...extra,
  };
}

function isoAgo(hours: number): string {
  return new Date(NOW.getTime() - hours * HOUR_MS).toISOString();
}

describe("liveTargets", () => {
  it("takes a SCHEDULED or LIVE ESPN match that kicked off less than 12 hours ago", () => {
    const snapshot = snapshotOf([
      matchOf("espn-1", { kickoffUtc: isoAgo(1) }),
      matchOf("espn-2", { kickoffUtc: isoAgo(2), status: "LIVE" }),
    ]);
    expect(liveTargets(snapshot, NOW).map((m) => m.id)).toEqual(["espn-1", "espn-2"]);
  });

  it("includes a kick-off at exactly now, and excludes 12 hours ago and a kick-off in the future", () => {
    const snapshot = snapshotOf([
      matchOf("now", { kickoffUtc: NOW.toISOString() }),
      matchOf("just-in", { kickoffUtc: new Date(NOW.getTime() - 12 * HOUR_MS + 1).toISOString() }),
      matchOf("twelve", { kickoffUtc: isoAgo(12) }),
      matchOf("future", { kickoffUtc: new Date(NOW.getTime() + MINUTE_MS).toISOString() }),
    ]);
    expect(liveTargets(snapshot, NOW).map((m) => m.id)).toEqual(["now", "just-in"]);
  });

  it("skips finished, postponed and cancelled matches", () => {
    const snapshot = snapshotOf(
      (["FINISHED", "POSTPONED", "CANCELLED"] as const).map((status) =>
        matchOf(status, { kickoffUtc: isoAgo(1), status }),
      ),
    );
    expect(liveTargets(snapshot, NOW)).toEqual([]);
  });

  it("skips a match that is not from ESPN, or whose competition has no ESPN slugs", () => {
    const snapshot = snapshotOf([
      matchOf("tsdb", { kickoffUtc: isoAgo(1), source: "thesportsdb" }),
      matchOf("none", { kickoffUtc: isoAgo(1), competitionId: "no-espn" }),
      matchOf("unknown", { kickoffUtc: isoAgo(1), competitionId: "not-in-snapshot" }),
    ]);
    expect(liveTargets(snapshot, NOW)).toEqual([]);
  });

  it("finds a match in a phase too, and lists one in both places once", () => {
    const both = matchOf("both", { kickoffUtc: isoAgo(1) });
    const phaseOnly = matchOf("phase-only", { kickoffUtc: isoAgo(2) });
    const phase: Phase = {
      competitionId: "liga-portugal",
      order: 1,
      name: "Final",
      kind: "ties",
      matches: [both, phaseOnly],
    };
    const ids = liveTargets(snapshotOf([both], [phase]), NOW).map((m) => m.id);
    expect(ids).toEqual(["both", "phase-only"]);
  });
});

/** An in-memory localStorage, because the tests run in Node. */
function fakeStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => {
      data.delete(key);
    },
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

function checkAt(checkedUtc: string, extra: Partial<LiveCheck> = {}): LiveCheck {
  return { checkedUtc, snapshotUtc: GENERATED, updates: {}, failed: false, ...extra };
}

beforeEach(() => {
  vi.stubGlobal("localStorage", fakeStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("readRecentLiveCheck", () => {
  const snapshot = snapshotOf([]);
  const store = (check: unknown) =>
    localStorage.setItem("footdash-live-check", JSON.stringify(check));

  it("is null when nothing is stored", () => {
    expect(readRecentLiveCheck(snapshot, NOW)).toBeNull();
  });

  it("returns a check under 5 minutes old, and not one 5 minutes old", () => {
    const fresh = checkAt(new Date(NOW.getTime() - 5 * MINUTE_MS + 1).toISOString());
    store(fresh);
    expect(readRecentLiveCheck(snapshot, NOW)).toEqual(fresh);
    store(checkAt(new Date(NOW.getTime() - 5 * MINUTE_MS).toISOString()));
    expect(readRecentLiveCheck(snapshot, NOW)).toBeNull();
  });

  it("is null for a check made for another snapshot", () => {
    store(checkAt(NOW.toISOString(), { snapshotUtc: "2026-12-06T11:00:00Z" }));
    expect(readRecentLiveCheck(snapshot, NOW)).toBeNull();
  });

  it("is null for a check from the future, for text that is not JSON and for the wrong shape", () => {
    store(checkAt(new Date(NOW.getTime() + MINUTE_MS).toISOString()));
    expect(readRecentLiveCheck(snapshot, NOW)).toBeNull();
    localStorage.setItem("footdash-live-check", "{not json");
    expect(readRecentLiveCheck(snapshot, NOW)).toBeNull();
    store({ checkedUtc: NOW.toISOString() });
    expect(readRecentLiveCheck(snapshot, NOW)).toBeNull();
  });

  it("is null when storage throws", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("denied");
      },
    });
    expect(readRecentLiveCheck(snapshot, NOW)).toBeNull();
  });
});

describe("applyLiveCheck", () => {
  const clock = {
    period: 1,
    minute: 45,
    addedMinutes: 2,
    pause: "half-time" as const,
    checkedUtc: NOW.toISOString(),
  };
  const liveUpdate = {
    status: "LIVE" as const,
    score: { home: 2, away: 1 },
    goalDetail: "scorers" as const,
    goals: [{ minute: "13'", side: "away" as const, scorer: "A", ownGoal: false, penalty: false }],
    redCards: [],
    liveClock: clock,
  };

  it("lays an update over a match in matches and in a phase, and leaves the input alone", () => {
    const target = matchOf("espn-1");
    const phase: Phase = {
      competitionId: "liga-portugal",
      order: 1,
      name: "Final",
      kind: "ties",
      matches: [target, matchOf("espn-other")],
    };
    const snapshot = snapshotOf([target, matchOf("espn-other")], [phase]);
    const updates = { "espn-1": liveUpdate };
    const applied = applyLiveCheck(snapshot, checkAt(NOW.toISOString(), { updates }));

    expect(applied.matches[0]).toMatchObject({
      status: "LIVE",
      score: { home: 2, away: 1 },
      goalDetail: "scorers",
      redCards: [],
      liveClock: clock,
    });
    expect(applied.phases[0]?.matches[0]?.status).toBe("LIVE");
    expect(applied.matches[1]).toBe(snapshot.matches[1]);
    expect(snapshot.matches[0]?.status).toBe("SCHEDULED");
    expect(snapshot.matches[0]?.liveClock).toBeUndefined();
  });

  it("leaves a match the snapshot already has finished or cancelled", () => {
    const done = matchOf("espn-1", { status: "FINISHED", score: { home: 3, away: 0 } });
    const cancelled = matchOf("espn-2", { status: "CANCELLED" });
    const snapshot = snapshotOf([done, cancelled]);
    const updates = { "espn-1": liveUpdate, "espn-2": liveUpdate };
    const applied = applyLiveCheck(snapshot, checkAt(NOW.toISOString(), { updates }));
    expect(applied.matches).toEqual([done, cancelled]);
  });

  it("keeps the fields an update lacks, and removes the clock unless the update is LIVE", () => {
    const live = matchOf("espn-1", {
      status: "LIVE",
      score: { home: 1, away: 0 },
      liveClock: { ...clock, minute: 30, addedMinutes: 0 },
    });
    const snapshot = snapshotOf([live]);
    const updates = { "espn-1": { status: "POSTPONED" as const } };
    const applied = applyLiveCheck(snapshot, checkAt(NOW.toISOString(), { updates }));
    expect(applied.matches[0]?.status).toBe("POSTPONED");
    expect(applied.matches[0]?.score).toEqual({ home: 1, away: 0 });
    expect(applied.matches[0] !== undefined && "liveClock" in applied.matches[0]).toBe(false);
  });

  it("drops a clock the update gives for a match that is no longer live", () => {
    const snapshot = snapshotOf([matchOf("espn-1")]);
    const updates = { "espn-1": { ...liveUpdate, status: "FINISHED" as const } };
    const applied = applyLiveCheck(snapshot, checkAt(NOW.toISOString(), { updates }));
    expect(applied.matches[0]?.status).toBe("FINISHED");
    expect(applied.matches[0] !== undefined && "liveClock" in applied.matches[0]).toBe(false);
  });
});

describe("runLiveCheck", () => {
  // The halftime fixture's events: id 401885378 is live at the break, 401885381 is later today.
  const liveId = "401885378";
  const laterId = "401885381";
  const scoreboardUrl = (day: string) =>
    `https://site.api.espn.com/apis/site/v2/sports/soccer/por.1/scoreboard?dates=${day}&limit=1000`;
  const summaryUrl = (id: string) =>
    `https://site.api.espn.com/apis/site/v2/sports/soccer/por.1/summary?event=${id}`;

  /** A fetch that answers from a table of URL to JSON (or "fail" for an HTTP error). */
  function mockFetch(answers: Record<string, unknown>) {
    const fetchMock = vi.fn(async (url: string) => {
      if (!(url in answers)) throw new Error(`unexpected request ${url}`);
      const answer = answers[url];
      if (answer === "fail") return new Response("nope", { status: 500 });
      return new Response(JSON.stringify(answer), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  /** The URLs the mock was asked for. */
  function requested(fetchMock: ReturnType<typeof mockFetch>): string[] {
    return fetchMock.mock.calls.map((call) => call[0]);
  }

  const live = matchOf(`espn-${liveId}`, { kickoffUtc: KICKOFF });
  const later = matchOf(`espn-${laterId}`, { kickoffUtc: "2026-12-06T16:00:00Z" });

  it("makes one scoreboard request for a league and day, adds the summary, and stores the check", async () => {
    const fetchMock = mockFetch({
      [scoreboardUrl("20261206")]: halftime,
      [summaryUrl(liveId)]: summaryHalftime,
    });
    const check = await runLiveCheck(snapshotOf([live, later]), NOW);

    const urls = requested(fetchMock);
    expect(urls.filter((url) => url.includes("/scoreboard"))).toEqual([scoreboardUrl("20261206")]);
    expect(urls.filter((url) => url.includes("/summary"))).toEqual([summaryUrl(liveId)]);

    expect(check.failed).toBe(false);
    expect(check.checkedUtc).toBe(NOW.toISOString());
    expect(check.snapshotUtc).toBe(GENERATED);
    // ESPN still has the later match as scheduled, so it gets no update.
    expect(Object.keys(check.updates)).toEqual([live.id]);
    const update = check.updates[live.id];
    expect(update?.status).toBe("LIVE");
    expect(update?.goalDetail).toBe("full");
    expect(update?.goals?.some((goal) => goal.assist !== undefined)).toBe(true);
    expect(update?.liveClock?.checkedUtc).toBe(NOW.toISOString());
    expect(readRecentLiveCheck(snapshotOf([live]), NOW)).toEqual(check);
  });

  it("asks once for each day, for matches on different days", async () => {
    const yesterday = matchOf("espn-401885377", { kickoffUtc: EARLY_NEW_YORK });
    const fetchMock = mockFetch({
      [scoreboardUrl("20261206")]: halftime,
      [scoreboardUrl("20261205")]: finished,
      [summaryUrl(liveId)]: summaryHalftime,
      [summaryUrl("401885377")]: summaryFinished,
    });
    const check = await runLiveCheck(snapshotOf([live, later, yesterday]), NOW);
    const boards = requested(fetchMock).filter((url) => url.includes("/scoreboard"));
    expect(boards.sort()).toEqual([scoreboardUrl("20261205"), scoreboardUrl("20261206")]);
    expect(check.updates["espn-401885377"]?.status).toBe("FINISHED");
  });

  it("keeps the scoreboard's scorers when the summary fails", async () => {
    mockFetch({ [scoreboardUrl("20261206")]: halftime, [summaryUrl(liveId)]: "fail" });
    const check = await runLiveCheck(snapshotOf([live]), NOW);
    expect(check.failed).toBe(false);
    expect(check.updates[live.id]?.goalDetail).toBe("scorers");
    expect(check.updates[live.id]?.goals?.every((goal) => goal.assist === undefined)).toBe(true);
  });

  it("asks for no summary when the competition has no assists", async () => {
    const fetchMock = mockFetch({ [scoreboardUrl("20261206")]: halftime });
    const noAssists = snapshotOf([live], [], {
      competitions: [competition("liga-portugal", { slugs: ["por.1"], assists: false })],
    });
    const check = await runLiveCheck(noAssists, NOW);
    expect(check.updates[live.id]?.goalDetail).toBe("scorers");
    expect(requested(fetchMock).some((url) => url.includes("/summary"))).toBe(false);
  });

  it("asks for no summary when the match has no goals", async () => {
    // The real board with the score and the goals taken away.
    const [first, ...others] = halftime.events;
    const competitionOf = first?.competitions[0];
    if (first === undefined || competitionOf === undefined) throw new Error("fixture changed");
    const goalless = {
      ...halftime,
      events: [
        {
          ...first,
          competitions: [
            {
              ...competitionOf,
              competitors: competitionOf.competitors.map((c) => ({ ...c, score: "0" })),
              details: [],
            },
          ],
        },
        ...others,
      ],
    };
    const fetchMock = mockFetch({ [scoreboardUrl("20261206")]: goalless });
    const check = await runLiveCheck(snapshotOf([live]), NOW);
    expect(check.updates[live.id]?.score).toEqual({ home: 0, away: 0 });
    expect(requested(fetchMock)).toEqual([scoreboardUrl("20261206")]);
  });

  it("is partly done when one scoreboard fails, and failed only when every one does", async () => {
    const yesterday = matchOf("espn-401885377", { kickoffUtc: EARLY_NEW_YORK });
    mockFetch({
      [scoreboardUrl("20261206")]: halftime,
      [scoreboardUrl("20261205")]: "fail",
      [summaryUrl(liveId)]: summaryHalftime,
    });
    const partial = await runLiveCheck(snapshotOf([live, yesterday]), NOW);
    expect(partial.failed).toBe(false);
    expect(Object.keys(partial.updates)).toEqual([live.id]);

    mockFetch({ [scoreboardUrl("20261206")]: "fail", [scoreboardUrl("20261205")]: "fail" });
    const total = await runLiveCheck(snapshotOf([live, yesterday]), NOW);
    expect(total.failed).toBe(true);
    expect(total.updates).toEqual({});
  });

  it("counts a thrown fetch and a bad body as failures, and never rejects", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new Error("offline"))),
    );
    expect((await runLiveCheck(snapshotOf([live]), NOW)).failed).toBe(true);
    mockFetch({ [scoreboardUrl("20261206")]: { events: "nope" } });
    expect((await runLiveCheck(snapshotOf([live]), NOW)).failed).toBe(true);
  });

  it("asks nothing and is not failed when there is no target", async () => {
    const fetchMock = mockFetch({});
    const check = await runLiveCheck(snapshotOf([matchOf("espn-1", { status: "FINISHED" })]), NOW);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(check).toMatchObject({ failed: false, updates: {} });
  });
});
