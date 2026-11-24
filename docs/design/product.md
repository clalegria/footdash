# Product and architecture
What footdash shows and how it is put together. DECIDED unless marked.

## Scope
- DECIDED: one question, "what's going on this week?", for one user. A few refreshes a day.
- DECIDED, out of scope: live scores, player databases, transfers, squads, xG, match stats,
  lineups, betting odds, user accounts. Link out (Zerozero, Transfermarkt) instead.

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
  daily and, hourly, only what `pnpm plan` finds due in the calendar → `public/data/*.json`,
  commits with `data:` (not for timestamp-only changes), and Cloudflare deploys it. Git is the database; a failed run leaves the last
  good snapshot live.
- DECIDED: the GitHub repo is private (snapshots republish third-party data). Deploys go
  through Cloudflare's Git integration: every push to `main` goes live, `data:` included.
- DECIDED: the whole subdomain sits behind Cloudflare Access (owner's email only): free
  API tiers are personal-use, and republishing TV listings is legally grey.
- DECIDED: `config/teams.yaml` holds the defaults, edited in GitHub's web editor (commit →
  rebuild). The gear at the top right opens `/settings`, which overrides the main and
  secondary teams per browser (localStorage, like the toggles); "Repor predefinições" goes
  back to the yaml. Syncing across devices would need a Worker + KV: not wanted for now.

## UI
Mobile-first. Top-right toggles, both remembered per browser:
- DECIDED: **theme**, dark by default, light on request, as in alt-hist-race-sim.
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
- **Footer**: per-provider "updated X ago" and stale warnings.
