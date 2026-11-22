# Dashboard layout
The home page. Supersedes the "Home" list layout in `product.md` for desktop. Baseline:
mockup v2, `docs/design/mockups/v2.html`, live at
https://claude.ai/artifact/5Jwv5ouwc2r1HKWSTwM1At (sample data, frozen at Sun 22 Nov 09:00).

## Desktop (DECIDED, owner approved v2 as the baseline, 2026-11-22)
- **One screen, no page scroll** at ~1440×900. Theme and PT/EN toggles top right; a
  footer line with per-provider freshness.
- **Top half**: 7 equal columns: Liga Portugal, PL, La Liga, Serie A, Bundesliga,
  Ligue 1, Champions League. Each is the full table with only `#`, team (short name),
  games played, points and **last-5 form** (up tick W, dot D, down tick L; shape carries
  the meaning, colour backs it). No position sparkline: the owner removed it.
- Cut lines under the European places and above relegation come from config. The UCL
  column shows ranks 1–12, a "⋯ 13–21" row, then 22–27, so both its cut lines show.
- Under each table, **top-3 scorers and top-3 assists** side by side.
- **Bottom half**: a calendar of **−3 … +3 days** (today in the middle, with a "now"
  marker), one line per match: score or kick-off, competition code, teams, PT channel or
  ▶ highlight. Busy days scroll inside their cell. Favourites tinted, important matches
  bold, Tier B dimmed.
- **Right sidebar** beside the calendar: Tier B (Eredivisie, Scottish Prem, Brasileirão,
  Championship), top 3 each.
- OPEN: calendar team names are cut off at ~160px per day: TLAs, two lines, or accept.

## Phone
- DECIDED: different from desktop; it can't show all this at once. OPEN: how. Propose
  and agree before building. Note `.claude/rules/ui.md` says mobile-first: the desktop
  dashboard comes first here by the owner's choice; the phone layout follows.

## Next session (handoff 2026-11-22): start building the dashboard
The owner said "start building this". Read `docs/ROADMAP.md` phase 1, `product.md`,
`trends.md`, `docs/sources.md`, `src/model.ts` and the rules in `.claude/rules/`. Nothing
is ingested yet: `public/data/` is empty and there is no `pnpm ingest`.
1. **Confirm the MVP cut with the owner** (one AskUserQuestion). PROPOSED: phase 1 builds
   the desktop dashboard from ESPN with the 7 tables, form computed from matches,
   top-3 goals and assists (ESPN `/statistics`, pulled forward from phase 2) and the
   calendar with scores and kick-offs. TV channels, highlights and Tier B stay out until
   their phases, and the layout leaves their slots empty. Also ask for the GitHub repo
   visibility and deploy trigger (`docs/DECISIONS.md`), which phase 1 needs.
2. **Plan it** (Opus): the snapshot JSON shapes in `public/data/` (settle them against
   `src/model.ts` before any parallel work), the ingest steps, and the UI components.
   The v2 mockup's script has the render logic to port: it's sample-only, don't copy
   its simulator.
3. **Build with implementers** per `AGENTS.md`: ingest (`scripts/ingest/`, ESPN
   provider, fixtures, `pnpm ingest`) and UI (`src/`) own disjoint files, so they can
   run in parallel once the shapes are fixed. The `implementer` agent type wasn't
   registered last session; if so again, use `general-purpose` with `model: "sonnet"`
   and paste the rules from `.claude/agents/implementer.md` into the brief.
4. Deploy and Cloudflare Access stay with the main agent (keys, Access).
