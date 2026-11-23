# Open decisions

Questions waiting on the owner. Confirm before implementing; do not assume. When one is
settled, delete it here and record the outcome where it now applies (a design doc, config,
or a `.claude/rules/` file).

## Highlights
- **Polling** (replaces the fixed 4-a-day cron): PROPOSED, driven by the calendar. An hourly
  Actions gate reads `dashboard.json` and runs ESPN `--competitions` for those with a match
  ended ~2 h ago, and `--only highlights` while a favourite/follow match lacks one (≤24 h);
  else it exits without a commit. Plus one full run a day. Budget: private repo 2000 Actions
  min/month, Cloudflare 500 builds/month (one per `data:` commit).
- **Liga Portugal**: VSPORTS's uploads feed has flash interviews and "Top Golos" but no
  per-match "Resumo:"; Sport TV posts only some. Where do LP highlights appear in Portugal?
- **Geo-blocking**: check a few ▶ links on the phone in Portugal (the runner can't tell).
- **Ingest guard**: it asks before `--only highlights` too, though that reads only
  YouTube. Let it pass? (`.claude/hooks/ingest-guard.mjs`, the owner's call.)
