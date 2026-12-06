# Product and architecture
What footdash shows and how it is put together. DECIDED unless marked.

## Scope
- DECIDED: one question, "what's going on this week?", for one user. A few refreshes a day.
- DECIDED, out of scope: player databases, transfers, squads, xG, match stats,
  lineups, betting odds, user accounts. Link out (Zerozero, Transfermarkt) instead.
- DECIDED (2026-12-06): live scores, checked once per page load (at most every 5 minutes)
  by the browser straight from ESPN (`src/live/`), for matches in play or not yet caught up
  by the snapshot: score, minute, goals, assists and red cards, and added to the league
  tables. No polling.

## Competition tiers
Tiers live in `config/competitions.yaml`; this is what each tier shows.

| Tier | Competitions | Shown |
|---|---|---|
| A | PL, La Liga, Serie A, Bundesliga, Ligue 1, Liga Portugal, UCL, UEL, UECL | Table + trends + week view + goals/assists + TV + highlights |
| B | Eredivisie, Scottish Prem, Belgium, Brasileirão, Turkey, Greece, Austria, Switzerland, Championship (+ config) | Top 5 + top scorer and assister + last/next round |
| C | Domestic cups, Libertadores | Week view with round name |
| N | World Cup, Euros, Nations League, Copa América, AFCON, WC/Euro qualifiers | Only while active; tournament table/bracket |

- DECIDED: "active" = a match inside `active_window_days` (±14). Inactive competitions
  leave the home view but stay in the nav.
- DECIDED: never hardcode a season; Europe is Aug–May, Brazil and Libertadores the
  calendar year. Resolve the current season from the provider.

## Architecture
- DECIDED: static snapshot site. `.github/workflows/ingest.yml` runs a full `pnpm ingest`
  daily and, hourly, only what `pnpm plan` finds due in the calendar, and uploads `dashboard.json` to R2, which
  the site Worker serves at `/data/`; a data update never deploys. A failed run uploads
  nothing, so the last good snapshot stays live.
- DECIDED (2026-12-01): the GitHub repo is public (portfolio); the README credits the data sources. Deploys go
  through Cloudflare's Git integration: every push to `main` goes live, except one touching only `data/`.
- DECIDED (2026-11-24): the site is public, no Cloudflare Access: the owner shares it with
  friends. `noindex` keeps it out of search engines.
- DECIDED: `config/teams.yaml` holds the defaults, edited in GitHub's web editor (commit →
  rebuild). The gear at the top right opens `/settings` (tabs Display, Teams, Cup rounds: `?tab=`), which overrides the main and
  secondary teams and cup rounds per browser (localStorage, like the toggles); "Repor predefinições" goes
  back to the yaml. Syncing across devices would need a Worker + KV: not wanted for now.
- DECIDED (2026-11-29): `/about` has four tabs (About, What's new, Known issues, Submit bug: `?tab=`), its prose in PT and EN following the language toggle (the PT marked as AI-translated); every page ends in one footer row with the credit line and links to `/about` and `/about?tab=submit-bug` (the dashboard's also says when the data was checked). Bug reports go to a Google Form (`src/lib/bugReport.ts`).

## UI
Mobile-first. Top-right toggles, both remembered per browser:
- DECIDED: **theme**, light by default, dark on request.
- DECIDED: **language**, Portuguese (default) or English; dates follow it (`Sáb 21 Nov` /
  `Sat 21 Nov`). Team and competition names stay as the provider gives them, except
  national teams (`Polónia` / `Poland`).
- **Home**: being redesigned as a one-screen desktop dashboard: `dashboard.md`. v1 was
  *Last 7 days* (results, ▶ highlight) and *Next 7 days* (fixtures, PT
  channel), grouped by day, sorted by importance; chips per tier and "favourites only".
- **Calendar**: Mon–Sun grid with prev/next week; each cell a chip (time, teams, channel).
- **Competition**: table with form dots, trend arrow, Δpos; goals and assists bar charts
  (Recharts, top 15); last/next round. Tier B: table and round only.
- **Tournament** (C/N while active): group tables or bracket list, plus fixtures.
- **Match actions**: ▶ highlight, ↗ Zerozero, ↗ Transfermarkt (ids from
  `teams.yaml` for priority teams, search URLs otherwise; OPEN: verify URL patterns).
- **Footer**: "Verificado às 00:02"; stale or overdue data shows a warning in the header.
