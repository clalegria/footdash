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

## Phone
- DECIDED: different from desktop; it can't show all this at once. OPEN: how. Propose
  and agree before building. Note `.claude/rules/ui.md` says mobile-first: the desktop
  dashboard comes first here by the owner's choice; the phone layout follows.

## Phase 1 status (2026-11-22)
- DECIDED, the MVP cut: 7 tables with form computed from matches, top-3 goals and
  assists, the calendar with scores and kick-offs. TV, highlights and Tier B slots stay
  empty until their phases.
- BUILT: `pnpm ingest` and the dashboard; it fits 1440×900 with real data.
- DECIDED: leaders show surnames (`surname()` in `src/lib/dashboard.ts`); a live match
  shows "a decorrer" / "in progress", never a score; team names are ESPN's.
- OPEN: calendar team names truncate; "UEFA Champions League" wraps in its header;
  `hidden_competitions` (teams.yaml) is not applied by ingest yet.
- DONE: private repo `clalegria/footdash`, `main` pushed (2026-11-22). No `gh` CLI on
  the owner's PC; the repo was created through the GitHub API.
- NEXT (handoff), main agent only, ask before creating anything outside the repo:
  1. `.github/workflows/ingest.yml`: the cron in `product.md`, `pnpm ingest`, commit
     `data:` if `dashboard.json` changed (`contents: write`). Check ESPN answers from a
     GitHub runner on the first manual run.
  2. `wrangler.jsonc` like alt-hist-race-sim's (assets `./dist`, SPA fallback).
  3. Owner, in Cloudflare: connect the repo (Git integration), add the custom domain
     `footdash.clalegria.dev`, then an Access app allowing only their email.
