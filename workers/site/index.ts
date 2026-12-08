// The site Worker. Cloudflare runs it first only for /data/* (see run_worker_first in
// wrangler.jsonc): it serves the public data files from the R2 bucket. Every other address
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

// The public files: the dashboard snapshot and the feeds view (news, podcasts, videos).
const PUBLIC_KEYS = ["dashboard.json", "feeds.json"];

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Not data: hand over to the web app's files.
    if (!url.pathname.startsWith("/data/")) {
      return env.ASSETS.fetch(request);
    }

    // Only the public files are served; rollback copies under snapshots/ never are.
    const readOnly = request.method === "GET" || request.method === "HEAD";
    const key = url.pathname.slice("/data/".length);
    if (!readOnly || !PUBLIC_KEYS.includes(key)) {
      return new Response("Not found", { status: 404 });
    }

    const object = await env.DATA.get(key);
    if (!object) {
      return new Response("Not found", { status: 404 });
    }

    const headers = new Headers({
      "Content-Type": "application/json; charset=utf-8",
      // no-cache = the browser may keep it but must ask first; the ETag makes that cheap.
      "Cache-Control": "no-cache",
      ETag: object.httpEtag,
    });

    // The browser already has this version: an empty 304 saves the download. Cloudflare
    // marks the ETag weak (W/"abc") when it compresses the file, and the browser sends that
    // back, so the W/ is dropped before comparing.
    const sent = request.headers.get("If-None-Match")?.replace(/^W\//, "");
    if (sent === object.httpEtag) {
      return new Response(null, { status: 304, headers });
    }

    return new Response(request.method === "HEAD" ? null : object.body, { headers });
  },
};
