import { describe, expect, it } from "vitest";
import finished from "../../tests/fixtures/espn/por1-scoreboard-20261205-finished.json";
import halftime from "../../tests/fixtures/espn/por1-scoreboard-20261206-halftime.json";
import {
  espnDay,
  liveClockOf,
  parseDisplayClock,
  parseScoreboard,
  type ScoreboardEntry,
  updateFromEntry,
} from "./parse.js";

const CHECKED = "2026-12-06T16:40:00.000Z";

function entryOf(json: unknown, eventId: string): ScoreboardEntry {
  const entry = parseScoreboard(json)?.get(eventId);
  if (entry === undefined) throw new Error(`no event ${eventId} in the fixture`);
  return entry;
}

describe("espnDay", () => {
  it("is the New York day: a 00:30Z kick-off belongs to the day before", () => {
    expect(espnDay("2026-11-05T00:30:00Z")).toBe("20261104");
    expect(espnDay("2026-11-04T22:30:00Z")).toBe("20261104");
  });

  it("follows New York's clock change: 04:00Z is the previous day in winter, the same day in summer", () => {
    expect(espnDay("2026-11-07T04:00:00Z")).toBe("20261106");
    expect(espnDay("2026-11-07T05:00:00Z")).toBe("20261107");
    // 2026-11-01 04:00Z is 00:00 in New York while daylight time lasts; 2026-04-05 is summer too.
    expect(espnDay("2026-11-01T04:00:00Z")).toBe("20261101");
    expect(espnDay("2026-04-05T04:00:00Z")).toBe("20260405");
    expect(espnDay("2026-04-05T03:59:00Z")).toBe("20260404");
  });
});

describe("parseDisplayClock", () => {
  it("reads a plain minute and a minute with added time", () => {
    expect(parseDisplayClock("67'")).toEqual({ minute: 67, addedMinutes: 0 });
    expect(parseDisplayClock("45'+2'")).toEqual({ minute: 45, addedMinutes: 2 });
    expect(parseDisplayClock("90'+3'")).toEqual({ minute: 90, addedMinutes: 3 });
    expect(parseDisplayClock("0'")).toEqual({ minute: 0, addedMinutes: 0 });
  });

  it("gives null for text that is not a clock", () => {
    expect(parseDisplayClock("HT")).toBeNull();
    expect(parseDisplayClock("")).toBeNull();
  });
});

describe("parseScoreboard", () => {
  it("reads the events by ESPN id, with the clock the ingest's schema leaves out", () => {
    const events = parseScoreboard(halftime);
    expect([...(events?.keys() ?? [])]).toEqual(halftime.events.map((e) => e.id));
    expect(entryOf(halftime, "401885378").period).toBe(1);
    expect(entryOf(halftime, "401885378").displayClock).toBe("45'+2'");
  });

  it("is null for JSON that is not a scoreboard", () => {
    expect(parseScoreboard({ events: "nope" })).toBeNull();
    expect(parseScoreboard(null)).toBeNull();
  });
});

describe("updateFromEntry: extra time", () => {
  const base = entryOf(finished, finished.events[0]?.id ?? "");
  const finishedWith = (name: string, displayClock: string): ScoreboardEntry => ({
    ...base,
    event: {
      ...base.event,
      status: { ...base.event.status, type: { name, state: "post", completed: true } },
    },
    displayClock,
  });

  it("marks a finished match that ended after extra time", () => {
    const update = updateFromEntry(finishedWith("STATUS_FINAL_AET", "120'+2'"), CHECKED);
    expect(update?.score?.extraTime).toBe(true);
  });

  it("does not mark a shoot-out straight after 90 minutes, or a plain full time", () => {
    expect(
      updateFromEntry(finishedWith("STATUS_FINAL_PEN", "96'"), CHECKED)?.score?.extraTime,
    ).toBeUndefined();
    expect(
      updateFromEntry(finishedWith("STATUS_FULL_TIME", "90'"), CHECKED)?.score?.extraTime,
    ).toBeUndefined();
  });
});

describe("liveClockOf", () => {
  const base = entryOf(halftime, "401885378");

  it("reads a minute in the first half", () => {
    const entry = { ...base, period: 1, displayClock: "34'" };
    expect(liveClockOf(entry, "STATUS_FIRST_HALF", CHECKED)).toEqual({
      period: 1,
      minute: 34,
      addedMinutes: 0,
      checkedUtc: CHECKED,
    });
  });

  it("reads added time in the second half", () => {
    const entry = { ...base, period: 2, displayClock: "90'+4'" };
    expect(liveClockOf(entry, "STATUS_SECOND_HALF", CHECKED)).toMatchObject({
      period: 2,
      minute: 90,
      addedMinutes: 4,
    });
  });

  it("marks half-time, keeping the minute the first half ended on", () => {
    expect(liveClockOf(base, "STATUS_HALFTIME", CHECKED)).toEqual({
      period: 1,
      minute: 45,
      addedMinutes: 2,
      pause: "half-time",
      checkedUtc: CHECKED,
    });
  });

  it("marks the extra-time break and the shoot-out, even when the clock is unreadable", () => {
    const pausedAt = (displayClock: string, period: number) => ({ ...base, period, displayClock });
    expect(liveClockOf(pausedAt("90'+5'", 2), "STATUS_END_OF_REGULATION", CHECKED)?.pause).toBe(
      "extra-time-break",
    );
    const shootOut = liveClockOf(pausedAt("", 5), "STATUS_SHOOTOUT", CHECKED);
    expect(shootOut).toMatchObject({ period: 5, minute: 0, pause: "shoot-out" });
  });

  it("has no pause for a status name it does not know", () => {
    const entry = { ...base, period: 3, displayClock: "95'" };
    const clock = liveClockOf(entry, "STATUS_SOMETHING_NEW", CHECKED);
    expect(clock).toMatchObject({ period: 3, minute: 95 });
    expect(clock !== undefined && "pause" in clock).toBe(false);
  });

  it("gives no clock without a period, or with an unreadable clock and no pause", () => {
    const noPeriod = { ...base, period: undefined };
    expect(liveClockOf(noPeriod, "STATUS_SECOND_HALF", CHECKED)).toBeUndefined();
    const garbled = { ...base, period: 2, displayClock: "?" };
    expect(liveClockOf(garbled, "STATUS_SECOND_HALF", CHECKED)).toBeUndefined();
  });
});

describe("updateFromEntry", () => {
  it("turns a real half-time event into a LIVE update with score, scorers, cards and a clock", () => {
    const update = updateFromEntry(entryOf(halftime, "401885378"), CHECKED);
    expect(update?.status).toBe("LIVE");
    expect(update?.score).toEqual({ home: 2, away: 1 });
    expect(update?.goalDetail).toBe("scorers");
    // Rio Ave (home) 2, Casa Pia (away) 1: the own goal counts for the home side.
    expect(update?.goals?.map((g) => [g.minute, g.side, g.ownGoal])).toEqual([
      ["13'", "away", false],
      ["21'", "home", true],
      ["45+1'", "home", false],
    ]);
    expect(update?.redCards).toEqual([]);
    expect(update?.liveClock).toMatchObject({ period: 1, minute: 45, addedMinutes: 2 });
    expect(update?.liveClock?.pause).toBe("half-time");
  });

  it("turns a finished event into a FINISHED update with goals and no clock", () => {
    const update = updateFromEntry(entryOf(finished, "401885377"), CHECKED);
    expect(update?.status).toBe("FINISHED");
    expect(update?.score).toEqual({ home: 2, away: 2 });
    expect(update?.goals).toHaveLength(4);
    expect(update?.liveClock).toBeUndefined();
  });

  it("says nothing about an event ESPN still has as scheduled", () => {
    expect(updateFromEntry(entryOf(halftime, "401885381"), CHECKED)).toBeNull();
  });

  /** The half-time event with the home side's score moved by `delta`. */
  function withHomeScoreMoved(delta: number) {
    const base = entryOf(halftime, "401885378");
    const competition = base.event.competitions[0];
    if (competition === undefined) throw new Error("no competition");
    const competitors = competition.competitors.map((c) =>
      c.homeAway === "home" ? { ...c, score: String(Number(c.score) + delta) } : c,
    );
    const event = { ...base.event, competitions: [{ ...competition, competitors }] };
    return { base, update: updateFromEntry({ ...base, event }, CHECKED) };
  }

  it("keeps the known scorers when ESPN has raised the score before naming the scorer", () => {
    const { base, update } = withHomeScoreMoved(1);
    const listed = updateFromEntry(base, CHECKED)?.goals ?? [];
    expect(listed.length).toBeGreaterThan(0);
    expect(update?.goals).toEqual(listed);
    expect(update?.goalDetail).toBe("scorers");
  });

  it("gives the scorers up when more are listed than the score allows", () => {
    const { update } = withHomeScoreMoved(-1);
    expect(update?.goals).toBeUndefined();
    expect(update?.goalDetail).toBeUndefined();
  });

  it("maps a suspended event to POSTPONED, with no score", () => {
    const base = entryOf(halftime, "401885378");
    const type = { name: "STATUS_SUSPENDED", state: "post", completed: false };
    const event = { ...base.event, status: { type } };
    expect(updateFromEntry({ ...base, event }, CHECKED)).toEqual({ status: "POSTPONED" });
  });
});
