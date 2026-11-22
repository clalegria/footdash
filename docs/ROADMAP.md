# Roadmap
What to build next, in order. Each phase ends deployed and usable. A finished item is
deleted; git keeps the history.

1. **MVP**: ESPN provider → Tier A tables and the "this week" list, deployed to
   `footdash.clalegria.dev` behind Cloudflare Access, with the ingest cron
   (`.github/workflows/refresh.yml`) committing `data:` snapshots. [product](design/product.md)
2. **History and trends**: daily snapshots in `data/history/`, form, trend arrows,
   importance sort, goals and assists charts. [trends](design/trends.md)
3. **PT TV**: rights map, overrides, "other countries" links. [tv](design/tv.md)
4. **Highlights**: YouTube RSS accumulation and matching. [highlights](design/highlights.md)
5. **Gaps**: Tier B, Tier C (UEL/UECL, cups, Libertadores) and Tier N (national teams,
   qualifiers); football-data.org as ESPN fallback; API-Football only for a real gap.
6. **Calendar view and ICS feed**. [calendar-feed](design/calendar-feed.md)
7. *(Optional)* settings UI, season backfill for trends, extra leagues.
