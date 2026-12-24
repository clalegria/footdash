import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  parseFeed,
  parsePlaylistPage,
  playlistItemsUrl,
  uulfFeedUrl,
  uulfPlaylistId,
} from "../../ingest/providers/youtube/parse.js";
import type { SourceOutcome } from "../merge.js";
import { readNewsSource, readYoutubeSource } from "./index.js";

const FIXTURE_DIR = join(import.meta.dirname, "..", "..", "..", "tests", "fixtures");
const fixture = (path: string): string => readFileSync(join(FIXTURE_DIR, path), "utf8");

const API_PAGE = fixture("youtube/playlistitems-dazn-20261123-page1.json");
const RSS = fixture("youtube/uulf-sporttv-20261123.xml");
const CHANNEL = "UCabc";
const KEY = "test-key";
const API_URL = playlistItemsUrl(uulfPlaylistId(CHANNEL), null);
const RSS_URL = uulfFeedUrl(CHANNEL);

type Reply = () => Response;
const ok =
  (body: string): Reply =>
  () =>
    new Response(body);
const status =
  (code: number): Reply =>
  () =>
    new Response("", { status: code });

const fetchMock = vi.fn<typeof fetch>();

/** Replies by URL; the durations call (videos.list) gets an empty page. */
function serve(api: Reply, rss: Reply): void {
  fetchMock.mockImplementation(async (input) => {
    const url = String(input);
    if (url === API_URL) return api();
    if (url === RSS_URL) return rss();
    return new Response(JSON.stringify({ items: [] }));
  });
}

const urls = (): string[] => fetchMock.mock.calls.map((call) => String(call[0]));

/** Runs the waits (retries, politeness gap) on the fake clock. */
async function settle<T>(promise: Promise<T>): Promise<T> {
  await vi.runAllTimersAsync();
  return promise;
}

function itemCount(outcome: SourceOutcome): number {
  if (!outcome.ok) throw new Error(outcome.error);
  return outcome.items.length;
}

function apiCount(): number {
  const parsed = parsePlaylistPage(JSON.parse(API_PAGE));
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.data.videos.length;
}

function rssCount(): number {
  const parsed = parseFeed(RSS);
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.data.filter((video) => !video.isShort).length;
}

/** What undici throws when it cannot connect. */
function connectError(): Error {
  const cause = Object.assign(new Error("Connect Timeout Error"), {
    code: "UND_ERR_CONNECT_TIMEOUT",
  });
  return new TypeError("fetch failed", { cause });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe("readYoutubeSource", () => {
  it("reads the Data API, with the key in the header only, and not the RSS", async () => {
    serve(ok(API_PAGE), ok(RSS));
    const outcome = await settle(readYoutubeSource(CHANNEL, KEY, undefined));
    expect(itemCount(outcome)).toBe(apiCount());
    expect(outcome).not.toHaveProperty("note");
    expect(urls()[0]).toBe(API_URL);
    expect(urls()).not.toContain(RSS_URL);
    expect(urls().join(" ")).not.toContain(KEY);
    const headers = fetchMock.mock.calls[0]?.[1]?.headers;
    expect(headers).toMatchObject({ "X-Goog-Api-Key": KEY });
  });

  it("falls back to the RSS, with a note, when the API fails", async () => {
    serve(status(403), ok(RSS));
    const outcome = await settle(readYoutubeSource(CHANNEL, KEY, undefined));
    expect(itemCount(outcome)).toBe(rssCount());
    expect(outcome).toMatchObject({ note: "via RSS (API: HTTP 403)" });
  });

  it.each([
    ["has no valid videos", JSON.stringify({ items: [] }), "no videos in the page"],
    ["is not JSON", "<html>", "response is not JSON"],
    ["has the wrong shape", "{}", "response is not a playlist page"],
  ])("falls back to the RSS when the API page %s", async (_name, body, error) => {
    serve(ok(body), ok(RSS));
    const outcome = await settle(readYoutubeSource(CHANNEL, KEY, undefined));
    expect(itemCount(outcome)).toBe(rssCount());
    expect(outcome).toMatchObject({ note: `via RSS (API: ${error})` });
  });

  it("carries both errors when both fail", async () => {
    serve(status(403), status(503));
    const outcome = await settle(readYoutubeSource(CHANNEL, KEY, undefined));
    expect(outcome).toEqual({ ok: false, error: "HTTP 503 (API: HTTP 403)" });
  });

  it("uses only the RSS without a key", async () => {
    serve(ok(API_PAGE), ok(RSS));
    const outcome = await settle(readYoutubeSource(CHANNEL, null, undefined));
    expect(itemCount(outcome)).toBe(rssCount());
    expect(outcome).not.toHaveProperty("note");
    expect(urls()).toEqual([RSS_URL]);
  });
});

describe("connection failures", () => {
  const url = "https://x.test/feed";

  it("succeeds on the second attempt", async () => {
    fetchMock.mockRejectedValueOnce(connectError()).mockResolvedValueOnce(new Response(RSS));
    const outcome = await settle(readNewsSource(url));
    expect(outcome.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("gives up after 3 attempts and says the cause", async () => {
    fetchMock.mockRejectedValue(connectError());
    const outcome = await settle(readNewsSource(url));
    expect(outcome).toEqual({ ok: false, error: "fetch failed (UND_ERR_CONNECT_TIMEOUT)" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("uses the cause's message when it has no code", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed", { cause: new Error("bad port") }));
    const outcome = await settle(readNewsSource(url));
    expect(outcome).toEqual({ ok: false, error: "fetch failed (bad port)" });
  });

  it("does not retry an HTTP error", async () => {
    fetchMock.mockImplementation(async () => status(503)());
    const outcome = await settle(readNewsSource(url));
    expect(outcome).toEqual({ ok: false, error: "HTTP 503" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not retry our own timeout", async () => {
    fetchMock.mockRejectedValue(new DOMException("timed out", "TimeoutError"));
    const outcome = await settle(readNewsSource(url));
    expect(outcome).toEqual({ ok: false, error: "timed out" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
