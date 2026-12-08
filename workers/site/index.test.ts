import { describe, expect, it } from "vitest";
import worker, { type Env } from "./index";

// A fake bucket holding one file, and a fake assets binding that says who answered.
function makeEnv(hasObject = true): Env {
  return {
    DATA: {
      get: async (key) =>
        hasObject && (key === "dashboard.json" || key === "feeds.json")
          ? { body: new Response('{"ok":true}').body as ReadableStream, httpEtag: '"abc"' }
          : null,
    },
    ASSETS: { fetch: async () => new Response("from assets") },
  };
}

const call = (path: string, init: RequestInit = {}, env = makeEnv()) =>
  worker.fetch(new Request(`https://footdash.test${path}`, init), env);

describe("site Worker", () => {
  it("serves the live snapshot with its headers", async () => {
    const res = await call("/data/dashboard.json");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/json; charset=utf-8");
    expect(res.headers.get("Cache-Control")).toBe("no-cache");
    expect(res.headers.get("ETag")).toBe('"abc"');
    expect(await res.text()).toBe('{"ok":true}');
  });

  it("serves the feeds file", async () => {
    const res = await call("/data/feeds.json");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('{"ok":true}');
  });

  it("answers 404 when the object is missing", async () => {
    const res = await call("/data/dashboard.json", {}, makeEnv(false));
    expect(res.status).toBe(404);
  });

  it("answers 304 when If-None-Match matches", async () => {
    const res = await call("/data/dashboard.json", { headers: { "If-None-Match": '"abc"' } });
    expect(res.status).toBe(304);
    expect(await res.text()).toBe("");
  });

  it("answers 304 for the weak ETag Cloudflare hands out after compressing", async () => {
    const res = await call("/data/dashboard.json", { headers: { "If-None-Match": 'W/"abc"' } });
    expect(res.status).toBe(304);
  });

  it("answers 200 when If-None-Match is an older version", async () => {
    const res = await call("/data/dashboard.json", { headers: { "If-None-Match": 'W/"old"' } });
    expect(res.status).toBe(200);
  });

  it("answers 404 for any other /data path", async () => {
    expect((await call("/data/other.json")).status).toBe(404);
    expect((await call("/data/snapshots/x.json")).status).toBe(404);
  });

  it("sends everything else to the assets", async () => {
    const res = await call("/competition/pl");
    expect(await res.text()).toBe("from assets");
  });
});
