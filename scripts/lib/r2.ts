/**
 * Cloudflare R2 uploads for the live snapshot. The only new network code outside providers/:
 * pnpm push-data is the one caller. Keys come from .env locally, Actions secrets in CI.
 */

const BUCKET = "footdash-data";

/** The object the site serves as /data/dashboard.json. */
export const LIVE_KEY = "dashboard.json";

/**
 * Where the dated copy goes: "snapshots/2026-11-28T14-17-03Z.json" for checkedUtc
 * "2026-11-28T14:17:03Z" (colons replaced, they are awkward in keys and file names).
 */
export function rollbackKey(checkedUtc: string): string {
  return `snapshots/${checkedUtc.replaceAll(":", "-")}.json`;
}

/**
 * Uploads `body` as a JSON object, through the endpoint wrangler's `r2 object put` uses. The
 * token is a standard API token with Workers R2 Storage: Edit; one made on the R2 page gets 403.
 * Throws with the status and response on non-2xx; the token is never in the message.
 */
export async function putObject(key: string, body: string): Promise<void> {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_R2_TOKEN;
  if (accountId === undefined || accountId === "") {
    throw new Error("CLOUDFLARE_ACCOUNT_ID is not set (.env locally, an Actions secret in CI)");
  }
  if (token === undefined || token === "") {
    throw new Error("CLOUDFLARE_R2_TOKEN is not set (.env locally, an Actions secret in CI)");
  }
  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/r2/buckets/${BUCKET}/objects/${key}`;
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
