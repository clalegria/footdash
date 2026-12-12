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

## Competitions
What the owner sees is the **tables view** a competition starts in (`view` in
`config/competitions.yaml`, movable in the dashboard): main, secondary or national. A
domestic cup belongs to its league (the league's `cups:`) and follows that league's view.
- `tier` in the config is a leftover from the first plan (A top leagues and UCL, B other
  leagues, C cups, N national teams). The code still reads it as a default view and to
  tell cups and national teams apart. OPEN: replace it with `view`, `type` and `hostId`.
- DECIDED: "active" = a match inside `active_window_days` (±14).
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
  rebuild). The gear at the top right opens `/settings` on Display (sections Display, Teams, Cup rounds: `?tab=`; a sidebar on desktop, tabs on a phone), which overrides the main and
  secondary teams and cup rounds per browser (localStorage, like the toggles); "Repor predefinições" goes
  back to the yaml. The Teams tab lists your picks first as chips (a chip's menu moves or removes it), then an "Add a team" search, then every team in folded leagues. The Cup rounds tab gives each cup "Secondary from" and "Main from" a round (or off); main wins where they overlap, a one-round cup gets one none/secondary/main choice, and the groups are folded. The Display tab groups its controls as Appearance (theme preview cards, text size, club colours), Layout (columns and days as steppers) and Live (live tables under live scores, locked while it is off). Syncing across devices would need a Worker + KV: not wanted for now.
- DECIDED (2026-11-29): `/about` has four tabs (About, What's new, Known issues, Submit bug: `?tab=`), its prose in PT and EN following the language toggle (the PT marked as AI-translated); every page ends in one footer row with the credit line and links to `/about` and `/about?tab=submit-bug` (the dashboard's also says when the data was checked). Bug reports go to a Google Form (`src/lib/bugReport.ts`).

## UI
Mobile-first. Top right: the language toggle and the settings gear, remembered per browser:
- DECIDED (2026-12-11): **theme** is a setting on /settings' Display tab, not in the header; five themes (light, dark, dim, blue, sand), light by default.
- DECIDED: **language**, Portuguese (default) or English; dates follow it (`Sáb 21 Nov` /
  `Sat 21 Nov`). Team and competition names are the provider's (English), except national teams
  (`Polónia` / `Poland`); Portuguese club names come from `names_pt` in `teams.yaml`, ESPN's wrong ones from `name_fixes`.
- **Home**: the one-screen dashboard, desktop and phone: `dashboard.md`. Competition detail
  lives in its card's popup; there are no separate competition, calendar or tournament pages.
- **Footer**: the credit line; stale or overdue data shows its warning here, with an amber warning icon in the header (its tooltip the same text), so the header never wraps.
