// The site Worker. Cloudflare runs it first only for /data/* (see run_worker_first in
// wrangler.jsonc): it serves the live snapshot from the R2 bucket. Every other address
// goes straight to the built web app (the ASSETS binding).

// Just the pieces of Cloudflare's R2 and assets API this file uses, declared by hand so we
// need no @cloudflare/workers-types package.
interface R2Object {
  body: ReadableStream;
  httpEtag: string;
}
interface R2Bucket {
  get(key: string): Promise<R2Object | null>;
}
interface Assets {
  fetch(request: Request): Promise<Response>;
}
export interface Env {
  DATA: R2Bucket;
  ASSETS: Assets;
}

const LIVE_KEY = "dashboard.json";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Not data: hand over to the web app's files.
    if (!url.pathname.startsWith("/data/")) {
      return env.ASSETS.fetch(request);
    }

    // Only the live snapshot is public; rollback copies under snapshots/ are never served.
    const readOnly = request.method === "GET" || request.method === "HEAD";
    if (!readOnly || url.pathname !== `/data/${LIVE_KEY}`) {
      return new Response("Not found", { status: 404 });
    }

    const object = await env.DATA.get(LIVE_KEY);
    if (!object) {
      return new Response("Not found", { status: 404 });
    }

    const headers = new Headers({
      "Content-Type": "application/json; charset=utf-8",
      // no-cache = the browser may keep it but must ask first; the ETag makes that cheap.
      "Cache-Control": "no-cache",
      ETag: object.httpEtag,
    });

    // The browser already has this version: an empty 304 saves the download.
    if (request.headers.get("If-None-Match") === object.httpEtag) {
      return new Response(null, { status: 304, headers });
    }

    return new Response(request.method === "HEAD" ? null : object.body, { headers });
  },
};
