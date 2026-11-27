# Live data without redeploys
Today git is the database: every `data:` commit makes Cloudflare rebuild and redeploy the
site, and the hourly highlights refresh commits almost every hour (videos age out of the
store), though nothing on the page changes. "Updated" also only moves on an ESPN fetch,
so it reads as stale on a quiet day. Two steps: stop the wasted deploys now, then move the
live snapshot out of git so data updates never deploy.

## Step 1: stop wasted deploys (no code)
- PROPOSED: in Workers Builds → footdash → build watch paths, exclude `data/**`. A commit
  touching only `data/highlights.json` or `data/history/` (not served) no longer deploys;
  `public/data/`, `src/`, `config/` still do. The owner sets it in the dashboard. Check the
  setting exists under that name, and the plan's build-minute limit.
- PROPOSED: header says the site checks hourly, e.g. `Atualizado Sex 27 Nov, 05:41 ·
  verificado de hora a hora`, so an old time on a quiet day doesn't look broken.

## Step 2: the snapshot lives in R2
- PROPOSED: the Ingest workflow uploads `dashboard.json` to an R2 bucket instead of
  committing it; a deploy happens only for code or config commits.
- PROPOSED: the site Worker gets a small script that serves `/data/*` from the R2 binding
  (run before assets) and leaves everything else to the static assets. `SNAPSHOT_URL` in
  `src/lib/snapshot.ts` stays the same, so the app doesn't change. A public bucket on its own
  subdomain would need no script, but it adds CORS and a second address.
- PROPOSED: every run writes a `checkedUtc` beside `generatedUtc` (last data change) and
  uploads, since an upload is free; the header shows the check time. Wording OPEN.
- PROPOSED: `data/history/` (daily, feeds trends) and `data/highlights.json` stay in git;
  with step 1 their commits don't deploy.
- DECIDED: a failed provider still never loses data: upload only after a good write, and
  `pnpm plan` and the ingest read the previous snapshot from R2 before running.
- PROPOSED: a Cloudflare API token scoped to write that one bucket, as an Actions secret
  (`.env.example` lists it). Set up by the main agent with the owner.
- OPEN: a `config/` change must reach R2 without waiting for the next run: a workflow on
  push to `config/**` running `pnpm ingest --local` and uploading?
- OPEN: local dev. Stop committing `public/data/dashboard.json` (gitignore it) and add
  `pnpm pull-data`, which downloads the live file from the site's own public URL?
- OPEN: rollback. Git history was the backup; R2 keeps no versions. Keep the last N
  uploads under dated keys, or rely on the daily copy in `data/history/`?
- OPEN: the ICS feed from [calendar-feed](calendar-feed.md) is data too: serve it from R2
  the same way.
- When built: update `CLAUDE.md` (static snapshot site, git is the database), the comment in
  `.github/workflows/ingest.yml`, and `wrangler.jsonc`.
