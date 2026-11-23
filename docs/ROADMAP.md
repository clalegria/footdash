# Roadmap
What to build next, in order. Each phase ends deployed and usable. A finished item is
deleted; git keeps the history.

1. **MVP** (minimum viable product: the first usable release): ESPN → the desktop dashboard,
   theme and PT/EN toggles, behind Cloudflare Access at `footdash.clalegria.dev`, with the
   ingest cron committing `data:` snapshots. [dashboard](design/dashboard.md); mockup: claude.ai/artifact/5Jwv5ouwc2r1HKWSTwM1At
2. **History and trends**: daily snapshots in `data/history/`, form, trend arrows,
   importance sort, goals and assists charts. [trends](design/trends.md)
3. **PT TV**: rights map, overrides, "other countries" links. [tv](design/tv.md)
4. **Highlights**: YouTube RSS accumulation and matching. [highlights](design/highlights.md)
5. **Gaps**: Tier B, Tier C (UEL/UECL, cups, Libertadores) and Tier N (national teams,
   qualifiers); football-data.org as ESPN fallback; API-Football only for a real gap.
6. **Cut lines**: replace the `# verify` guesses in `competitions.yaml` `cut_lines` with
   real European and relegation places per season (ESPN standings entries may carry a
   zone note to derive them from). [dashboard](design/dashboard.md)
7. **Calendar view and ICS feed**. [calendar-feed](design/calendar-feed.md)
8. *(Optional)* more settings on `/settings` (teams done), season backfill for trends, extra leagues.
