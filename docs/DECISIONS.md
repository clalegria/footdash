# Open decisions

Questions waiting on the owner. Confirm before implementing; do not assume. When one is
settled, delete it here and record the outcome where it now applies (a design doc, config,
or a `.claude/rules/` file).

## Highlights
- **Polling**: a feed holds 15 uploads, ~7 h of DAZN Portugal on a Sunday; the planned
  4-a-day cron can miss some. PROPOSED: a second workflow running `pnpm ingest --only
  highlights` (YouTube only, no ESPN) every 2 h, Fri–Mon.
- **Liga Portugal**: VSPORTS's uploads feed has flash interviews and "Top Golos" but no
  per-match "Resumo:"; Sport TV posts only some. Where do LP highlights appear in Portugal?
- **Geo-blocking**: check a few ▶ links on the phone in Portugal (the runner can't tell).
- **Ingest guard**: it asks before `--only highlights` too, though that reads only
  YouTube. Let it pass? (`.claude/hooks/ingest-guard.mjs`, the owner's call.)
