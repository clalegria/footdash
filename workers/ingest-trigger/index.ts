// Starts the Ingest workflow on a timer, because GitHub's own `schedule` stopped firing for
// private repos (community discussion #212710, since about 2026-11-10). Cloudflare runs
// `scheduled` at each cron in wrangler.jsonc; this asks GitHub's API for a manual run
// (workflow_dispatch), the same as pressing "Run workflow". Nothing else: the workflow
// itself decides what is due.

interface Env {
  /** Fine-grained GitHub token, footdash only, "Actions: read and write". A Worker secret. */
  GITHUB_TOKEN: string;
}

/** The part of Cloudflare's ScheduledController this Worker uses. */
interface ScheduledEvent {
  cron: string;
}

const DISPATCH_URL =
  "https://api.github.com/repos/clalegria/footdash/actions/workflows/ingest.yml/dispatches";

/** Must match the daily cron in wrangler.jsonc (and in ingest.yml). */
const FULL_CRON = "41 5 * * *";

export default {
  async scheduled(event: ScheduledEvent, env: Env): Promise<void> {
    const mode = event.cron === FULL_CRON ? "full" : "plan";

    const response = await fetch(DISPATCH_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "footdash-ingest-trigger",
      },
      body: JSON.stringify({ ref: "main", inputs: { mode } }),
    });

    // GitHub answers 204 with no body when the run is queued. Throwing marks this
    // invocation as failed in the Worker's logs.
    if (!response.ok) {
      throw new Error(`dispatch ${mode} failed: ${response.status} ${await response.text()}`);
    }
    console.log(`dispatched Ingest, mode=${mode}`);
  },
};
