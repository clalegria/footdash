/**
 * Cloudflare R2 access for the live snapshot and the standings history. The only new network
 * code outside providers/: pnpm push-data and pnpm pull-data are the callers. Keys come from
 * .env locally, Actions secrets in CI.
 */

const BUCKET = "footdash-data";

/** The object the site serves as /data/dashboard.json. */
export const LIVE_KEY = "dashboard.json";

/**
 * Each table's ESPN positions over the last days, for the ▲/▼ arrows
 * (scripts/ingest/standingsHistory.ts). Private: the site's Worker does not serve it.
 */
export const HISTORY_KEY = "history/standings.json";

/**
 * Where the dated copy goes: "snapshots/2026-11-28T14-17-03Z.json" for checkedUtc
 * "2026-11-28T14:17:03Z" (colons replaced, they are awkward in keys and file names).
 */
export function rollbackKey(checkedUtc: string): string {
  return `snapshots/${checkedUtc.replaceAll(":", "-")}.json`;
}

/** The account id, token and object URL for `key`; throws when a key is not set. */
function objectRequest(key: string): { url: string; token: string } {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_R2_TOKEN;
  if (accountId === undefined || accountId === "") {
    throw new Error("CLOUDFLARE_ACCOUNT_ID is not set (.env locally, an Actions secret in CI)");
  }
  if (token === undefined || token === "") {
    throw new Error("CLOUDFLARE_R2_TOKEN is not set (.env locally, an Actions secret in CI)");
  }
  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/r2/buckets/${BUCKET}/objects/${key}`;
  return { url, token };
}

/**
 * Downloads an object as text, through the same endpoint as putObject. Returns null when the
 * object does not exist (404); throws on any other non-2xx, without the token in the message.
 */
export async function getObject(key: string): Promise<string | null> {
  const { url, token } = objectRequest(key);
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const text = await response.text();
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`R2 GET ${key} failed: ${response.status} ${text}`);
  return text;
}

/**
 * Uploads `body` as a JSON object, through the endpoint wrangler's `r2 object put` uses. The
 * token is a standard API token with Workers R2 Storage: Edit; one made on the R2 page gets 403.
 * Throws with the status and response on non-2xx; the token is never in the message.
 */
export async function putObject(key: string, body: string): Promise<void> {
  const { url, token } = objectRequest(key);
  const response = await fetch(url, {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body,
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`R2 PUT ${key} failed: ${response.status} ${text}`);
  }
}
