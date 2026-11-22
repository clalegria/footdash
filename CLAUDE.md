# CLAUDE.md — footdash

> Personal football dashboard answering one question: **"What's going on this week?"**
> Target URL: `footdash.clalegria.dev`. Owner: Cláudio (dev handle `clalegria`).

---

## 0. Read this first (instructions for Claude Code)

**About the owner**
- Senior RPGLE/SQL developer (IBM i, 17 yrs). Strong on data modelling, SQL and batch processing. **Beginner** in TypeScript and modern web tooling.
- Builds side projects mostly by vibe-coding with Claude Code and reviews the code only lightly. So:
  - Prefer **boring, explicit code** over clever abstractions. No metaprogramming, no deep generic types.
  - Explain any architectural choice in 1–3 sentences when you make it.
  - **Ask before adding a dependency** that isn't already listed in §4.
  - Every data-transform function gets a Vitest test that runs against recorded fixture JSON. Tests never call the network.
- Lives in Funchal, Madeira. Timezone `Atlantic/Madeira`, which is always the same offset as Lisbon. Display all times in this zone, 24h format, Portuguese-style dates (`sáb 21 nov`).

**Before scaffolding anything**
1. Look at the sibling folders (`../*`) and report back briefly:
   - The **TypeScript/React racing-management game** repo: copy its stack choices, `biome.json`, `tsconfig`, pnpm setup and folder conventions where they apply. It is the house style.
   - The **World Cup 2026 data repo** (Python, `soccerdata`/FotMob, SQLite): read it for lessons on data fetching, IDs and rate limits. Note that `soccerdata` has since **dropped its FotMob scraper** after takedown requests, so don't assume that code still works.
   - The **personal static website** repo (Cloudflare-hosted): copy *exactly* how it deploys to Cloudflare (Pages vs Workers static assets, wrangler config, DNS). This subdomain should deploy the same way.
   - Any **football calendar sync** repo or notes (planned project: priority-team fixtures + PT TV channel into Google Calendar). This project overlaps heavily with it. See §9.
2. Run the **source probe** (§5.4) before building any ingestion code, and write the findings to `docs/sources.md`.
3. Propose the folder scaffold and wait for an OK.

---

## 1. Product scope

### In scope
| Feature | Notes |
|---|---|
| League tables | Tier A leagues: full table plus trend indicators |
| Trend outlook | Is a team improving or getting worse? See §6 for exact definitions |
| This week | Results from the last 7 days and fixtures for the next 7, across followed competitions, sorted by importance |
| Calendar | Week grid of fixtures with local kick-off times |
| PT TV channel | Which Portuguese channel shows each match |
| Other countries' TV | Expandable "more TV" section. **Link out**, don't scrape (§7) |
| Highlights | Link to official highlight video (e.g. DAZN PT, Sport TV, league channels on YouTube) |
| Goals & assists chart | Per competition, top ~15 |
| External links | Zerozero / Transfermarkt / competition page for anything deeper |
| Priority settings | Which teams matter most (drives sorting and highlighting) |

### Explicitly out of scope
- Live scores or second-by-second updates. A few refreshes a day is enough.
- Player databases, transfer news, squad pages, xG, match stats, lineups. Link out instead.
- User accounts or multi-user support. The site has exactly one user.
- Betting odds.

### Competition tiers
| Tier | Competitions | Shown |
|---|---|---|
| **A** (full) | Premier League, La Liga, Serie A, Bundesliga, Ligue 1, Liga Portugal, **UEFA Champions League** | Table + trends + week view + scorers/assists + TV + highlights |
| **B** (light) | Eredivisie, Scottish Premiership, Brasileirão, EFL Championship (+ others added via config) | Table + last/next round results, no charts |
| **C** (when active) | Europa League, Conference League; domestic cups of EN/ES/IT/DE/FR/PT (FA Cup, Copa del Rey, Coppa Italia, DFB-Pokal, Coupe de France, Taça de Portugal; League Cup / Taça da Liga optional); Copa Libertadores | Fixtures/results in the week view, plus the round name. UEL/UECL also get a group/league-phase table |
| **N** (national teams, when active) | World Cup, Euros, Nations League, Copa América, AFCON + **qualifiers** for WC and Euros | Shown only while there are matches within ±14 days. Tournament table/bracket while live |

"When active" means the competition has a match within the configurable window (default: 14 days back, 14 days ahead). Otherwise it is hidden from the home view but still reachable from the nav.

Season shapes differ: Europe runs Aug–May, while Brazil and the Libertadores follow the calendar year. Never hardcode a season. Always resolve the "current season" from the provider.

---

## 2. Architecture (recommended, confirm with owner)

### 2.1 Static snapshot site (chosen default)

```
GitHub Actions (cron, ~4×/day)
   └─ pnpm ingest   → calls providers, normalizes, derives trends
        └─ writes public/data/*.json  + data/history/YYYY-MM-DD/*.json
   └─ commit data → build (Vite) → deploy to Cloudflare
Browser → static HTML/JS → fetches /data/*.json
Cloudflare Access (Zero Trust, free tier) → protects the whole subdomain (only Cláudio's email)
```

**Why this design**
- No server, no database to run, nothing to patch. If ingestion fails, the site keeps serving the last good snapshot.
- **Git is the database.** Daily standings snapshots in `data/history/` give the history the trend computation needs (position 7/28 days ago), and you can inspect it with plain `git log`/diff. It's a familiar model for a batch-job person: nightly batch → flat files.
- API keys only ever live in GitHub Actions secrets. They are never shipped to the browser.

**Alternative (don't build unless asked):** a Cloudflare Worker with Cron Triggers plus D1 (SQLite). This gives a real DB and a runtime settings UI, but adds Worker CPU limits, migrations and secrets handling at runtime. Revisit only if a runtime settings UI becomes a must-have (§8).

### 2.2 Privacy
Put the **whole subdomain behind Cloudflare Access** rather than only a settings page:
1. Free tiers of the data APIs are licensed for personal/non-commercial use, and publicly republishing aggregated third-party data (especially TV listings) is legally grey.
2. Settings are just a config file (§8), so there's no separate "private part" to protect.

---

## 3. Data sources (as researched Nov 2026; verify with the probe)

> **Decided 2026-11-22 after the probe:** ESPN (§3.3) is the **primary** source for all competitions (fixtures, standings, goals + assists leaderboards; one team id across competitions). football-data.org (§3.1) is the **fallback** for its 12. API-Football (§3.2) only if a gap appears. Details: `docs/sources.md`.

### 3.1 Primary: football-data.org (free tier, permanent)
- Free tier: **12 competitions**: Champions League (`CL`), Premier League (`PL`), Championship (`ELC`), Bundesliga (`BL1`), Serie A (`SA`), La Liga (`PD`), Ligue 1 (`FL1`), Eredivisie (`DED`), Primeira Liga (`PPL`), Brasileirão Série A (`BSA`), World Cup (`WC`), Euros (`EC`).
- Rate limit **10 requests/minute**. Scores are delayed on the free tier, which is fine here.
- REST v4, base `https://api.football-data.org/v4/`, header `X-Auth-Token`.
- Useful endpoints: `/competitions/{code}/standings`, `/competitions/{code}/matches?dateFrom=&dateTo=`, `/competitions/{code}/scorers?limit=`, `/matches?competitions=PL,PD,...&dateFrom=&dateTo=` (check the max date range allowed).
- ⚠️ `/scorers` is sorted **by goals**. Its `assists` field only covers those top scorers, so it is **not** a top-assists list. A real assists leaderboard needs another source (API-Football `/players/topassists`) or must be labelled "assists among top scorers".
- ⚠️ `form` on standings may be null on free. Compute form from match results yourself.

Covers all of Tier A, plus Eredivisie, Championship and Brasileirão, plus the WC/Euro final tournaments.

### 3.2 Gap filler: API-Football (api-sports.io, free plan)
- Free plan: **100 requests/day**, resets 00:00 UTC, all endpoints, ~1,200 leagues. Base `https://v3.football.api-sports.io/`, header `x-apisports-key`.
- ⚠️ **Must verify in the probe:** whether the free plan can read the **current season**. Historically, free plans have been limited in which seasons they can access. If it can't, use §3.3 for the gaps.
- Use it for: Scottish Premiership, Europa League, Conference League, domestic cups, Libertadores, Nations League, WC/Euro qualifiers, Copa América, AFCON, and optionally `/players/topassists` for Tier A.
- Budget: ingestion must track and log daily usage from the `x-ratelimit-requests-remaining` header and hard-stop at 90. Plan roughly 1 fixtures call per gap competition per run, and only for active competitions.

### 3.3 Fallback: ESPN public site API (unofficial, no key)
- Undocumented JSON used by espn.com, e.g. `https://site.api.espn.com/apis/site/v2/sports/soccer/{slug}/scoreboard?dates=YYYYMMDD-YYYYMMDD` and `.../apis/v2/sports/soccer/{slug}/standings`.
- Slugs to verify in the probe: `sco.1`, `uefa.europa`, `uefa.europa.conf`, `conmebol.libertadores`, `eng.fa`, `esp.copa_del_rey`, `ger.dfb_pokal`, `ita.coppa_italia`, `fra.coupe_de_france`, `por.taca.portugal`, `uefa.nations`, `fifa.worldq.uefa`, `conmebol.america`, `caf.nations`.
- Unofficial: it can change without notice, so wrap it behind the same provider interface. Its `broadcasts` field lists US channels, not Portuguese ones.

### 3.4 Not used (and why)
- **FotMob**: richest data and even has a Portugal TV guide, but the API is now signed and behind Cloudflare, scraping is against its terms, and community libraries keep breaking. Don't build on it.
- **Sportmonks free**: only Danish Superliga and Scottish Premiership.
- **TheSportsDB free (key `123`)**: capped results, so not reliable for fixture lists. It's acceptable for team badges/logos if needed.
- **FBref**: lost its advanced stats in Jan 2026 and offers no API.

### 3.5 Highlights: YouTube
- Primary: **channel RSS feeds**, `https://www.youtube.com/feeds/videos.xml?channel_id=UC...`. No key or quota, and returns the latest ~15 uploads per channel. Each ingest run polls them and **accumulates** results into `data/highlights.json` (keep 14 days).
- Optional: YouTube Data API v3 (`YOUTUBE_API_KEY`) via `playlistItems.list` on the channel's uploads playlist (1 quota unit). **Never** use `search.list` (100 units per call).
- Channel list in `config/highlight-channels.yaml`, per competition. Candidates (resolve channel IDs in the probe): DAZN Portugal, Sport TV, Liga Portugal, LaLiga, Bundesliga, Serie A, Ligue 1, UEFA, plus PL/Championship sources available in PT. Many official highlights are **geo-blocked**. What matters is whether they play *in Portugal*, not on the GitHub runner.
- Matching: the video title contains both teams' names or aliases (`config/teams.yaml`), and it was published 0–72 h after kickoff. If there's no match, show nothing rather than guessing.

---

## 4. Stack

Mirror the sibling game repo unless the probe of `../` shows otherwise:
- **pnpm**, **TypeScript** (strict), **Vite**, **React**, **Tailwind**, **shadcn/ui**, **Recharts**, **Vitest**, **Biome**.
- Also approved, matching alt-hist-race-sim: **TanStack Router** (file routes in `src/routes/`), **Radix** primitives + `clsx` + `tailwind-merge` (shadcn's building blocks, added per component), self-hosted **Archivo** + **IBM Plex Mono** via `@fontsource`.
- Ingestion: plain Node TS scripts run with `tsx`, using no framework. Use `fetch`, `zod` for validating provider responses, and `yaml` for config.
- Dates: `date-fns` + `@date-fns/tz` (the official successor to `date-fns-tz`); see `src/lib/time.ts`. All stored timestamps are **UTC ISO strings**, converted to `Atlantic/Madeira` only in the UI.
- Single package, not a monorepo. Keep it small.

---

## 5. Repo layout & ingestion

```
footdash/
  CLAUDE.md
  config/
    competitions.yaml        # id, name, tier, provider + provider ids, active window, links
    teams.yaml               # priorities, aliases, canonical ids, zerozero/transfermarkt ids
    broadcasters-pt.yaml     # PT rights map + per-team exceptions
    tv-overrides.yaml        # manual per-match fixes (optional)
    highlight-channels.yaml
  scripts/
    probe/                   # one-off source verification scripts (§5.4)
    ingest/
      providers/             # footballData.ts, apiFootball.ts, espn.ts, youtubeRss.ts
      normalize.ts           # provider JSON → canonical model (§5.1)
      teams.ts               # cross-provider team identity resolution (§5.2)
      derive.ts              # trends, importance score, active competitions
      tv.ts                  # PT channel resolution
      highlights.ts
      index.ts               # orchestrates, writes outputs, never throws away last-good data
  data/history/YYYY-MM-DD/   # daily standings snapshots (committed)
  public/data/               # current snapshot consumed by the UI (committed)
  src/                       # Vite React app
  tests/fixtures/            # recorded provider responses
  docs/sources.md            # probe results, coverage matrix, quirks
  .github/workflows/refresh.yml
```

### 5.1 Canonical model (provider-agnostic)
```ts
Competition { id, name, tier, type: 'league'|'cup'|'tournament', season, active }
Team        { id /* canonical slug */, name, shortName, crestUrl?, links }
Match       { id, competitionId, round?, stage?, kickoffUtc, status: 'SCHEDULED'|'LIVE'|'FINISHED'|'POSTPONED'|'CANCELLED',
              home: TeamRef, away: TeamRef, score?: {home, away, pens?}, tvPt?: TvInfo, highlight?: {url, title, channel},
              importance: number, source: string }
StandingRow { competitionId, group?, position, teamId, played, won, drawn, lost, gf, ga, gd, points,
              form: ('W'|'D'|'L')[], trend: Trend }
ScorerRow   { competitionId, playerName, teamId, goals, assists?, penalties? }
```
The UI only ever reads the canonical model. Provider quirks stay inside `providers/`.

### 5.2 ⚠️ Team identity across providers (the hidden hard part)
The same club has different IDs and names in each provider ("Sporting CP" / "Sporting Clube de Portugal" / "Sporting"; "Bayern München" / "Bayern Munich"), and highlight titles use yet another name. Approach:
- Canonical id = slug (`fc-porto`, `fc-barcelona`). `teams.yaml` maps each priority team to its provider IDs and aliases.
- For non-priority teams, generate the slug from a normalized name (lowercase, strip accents, remove `FC|CF|SC|AC|SL|...`, collapse spaces). Log every unresolved or ambiguous name to `docs/unmatched-teams.md` so it can be fixed by hand.
- Never fuzzy-match silently across providers for anything user-visible without logging it.

### 5.3 Ingestion rules
- Throttle per provider: football-data ≥ 6.5 s between calls; API-Football respects the daily budget.
- One provider failing must **not** fail the run. Keep that provider's previous output, mark it `stale: true` with `lastSuccessUtc`, and have the UI show a small "data from X h ago" badge.
- Validate every response with zod. If validation fails, treat it as a provider failure, not a crash.
- Idempotent: re-running within the same day overwrites today's history snapshot.
- Schedule (UTC cron, best effort): `0 6,12,18,23 * * *`. GitHub cron can be delayed, which is fine here.

### 5.4 Source probe (first task)
`pnpm probe` → for every competition in `competitions.yaml`, try each candidate provider for the **current season** and print a coverage matrix: fixtures ✓/✗, standings ✓/✗, scorers ✓/✗, assists ✓/✗, plus requests used. Also resolve the YouTube channel IDs. Save the result to `docs/sources.md` and pick the provider per competition from that.

---

## 6. Trend & importance logic (deterministic, unit-tested)

**Form**: last 5 league results, computed from matches.

**Trend** per team in league tables:
- `ppgRecent` = points per game over the last 5 league matches; `ppgSeason` = season PPG.
- `posDelta7` = position 7 days ago − position today (from `data/history`); `posDelta28` likewise.
- Arrow: ▲ if `ppgRecent − ppgSeason ≥ +0.4` or `posDelta28 ≥ +3`; ▼ if `≤ −0.4` or `≤ −3`; otherwise ▬. Thresholds live in config.
- Show a tiny sparkline of position over the season (from history) on Tier A only. Until history accumulates, there is nothing to show for that part.
- Optional later: backfill history by replaying the season's results into tables, which removes the cold-start problem.

**Importance score** for sorting the week view (simple additive and tweakable in config):
`+50` a favourite team plays · `+20` a followed team plays · `+15` both teams in the top 4/top 6 · `+10` Tier A · `+10` knockout match · `+25` final · `+10` configured derby/clássico pair · `+5` title/relegation six-pointer (both within 3 pts and near the top/bottom).

---

## 7. TV listings

**Portugal (primary)** is resolved in this order:
1. `tv-overrides.yaml` (manual, per match id). Shown as confirmed.
2. `broadcasters-pt.yaml` rights map: competition → default channel(s), with team-specific exceptions. Shown as **"likely"** (italic), because a rights map can't know the exact channel number for every match.
3. Unknown → "—".

Seed rights map (**verify each season**, since rights move):
| Competition | PT broadcaster (seed) | Notes |
|---|---|---|
| Premier League | DAZN | Deal runs 2025-26 → 2027-28 |
| La Liga | DAZN | |
| Liga Portugal | Sport TV | Exceptions: Benfica home games → BTV; check others (e.g. some clubs' home games) |
| Champions League | Sport TV / DAZN (split) | Both carry matches; per-match override needed for accuracy |
| Europa League / Conference League | DAZN (most) + Sport TV (first pick) | DAZN exclusive for UEL from 2027-31 |
| Serie A, Ligue 1 | Sport TV (seed, verify) | |
| Bundesliga, DFB-Pokal | TODO verify | |
| Portugal national team | Free-to-air (RTP/SIC/TVI) + Sport TV | Major tournaments |

**Other countries**: no scraping. Show a "📺 other countries" link per match that opens a LiveSoccerTV search for "Home vs Away" (verify URL pattern). If a provider happens to return broadcasts (ESPN = US), show them labelled by country.

---

## 8. Settings / priorities

v1 = **config file, no UI.** `config/teams.yaml`:
```yaml
favourites:   # always surfaced, highlighted, all competitions incl. cups & friendlies-if-available
  - fc-porto
  - fc-barcelona
  - portugal          # national team
follow:       # boosted in sorting
  - cs-maritimo       # example — edit me
hidden_competitions: []
derbies:
  - [fc-porto, sl-benfica]
  - [sl-benfica, sporting-cp]
  - [fc-porto, sporting-cp]
week_window_days: { past: 7, future: 7 }
```
Editing it in GitHub's web editor triggers a commit, which triggers a rebuild, so it can be changed from a phone.

v2 (only if asked): an in-app settings page that writes to Cloudflare KV/D1. That requires a Worker, so revisit §2.1.

---

## 9. Overlap: football calendar sync

The planned "fixtures of ~20–40 priority teams + PT TV channel → Google Calendar" tool needs **the same data**. Recommended: footdash publishes an **ICS feed** (`/data/favourites.ics`, generated at ingest with TV channel in the event description). Subscribe to it once in Google Calendar. No Google OAuth, no separate app.
- Caveat: Google Calendar refreshes subscribed ICS feeds slowly (often 12–24 h) and on its own schedule. That's fine for a 2-week horizon.
- Caveat: Cloudflare Access would block Google's fetcher. Serve the `.ics` from a bypass path with an unguessable token in the filename, or exclude that path from Access.

---

## 10. UI

Mobile-first (it'll mostly be read on a phone), dark mode by default, **English labels** (owner's choice) with Portuguese-style dates.

- **Home / "Esta semana"**: two lists, *Last 7 days* (results with highlight ▶ icon) and *Next 7 days* (fixtures with PT channel). Sorted by importance, grouped by day. Filter chips per tier and "favourites only".
- **Calendar**: week grid (Mon–Sun) with prev/next week buttons. Each cell is a compact match chip (time, teams, channel).
- **Competition page**: table with form dots + trend arrow + Δpos, goals & assists bar chart (Recharts, top 15), last/next round. Tier B shows the table and round only.
- **Tournament page** (Tier N/C when active): group tables or bracket list, plus fixtures.
- **Match row actions**: ▶ highlight, 📺 more TV, ↗ Zerozero, ↗ Transfermarkt. Use direct IDs from `teams.yaml` for priority teams, and search URLs otherwise (verify URL patterns).
- Footer: per-provider "updated X ago" + stale warnings.

Read the `dataviz` / frontend design guidance in sibling repos if present. Keep charts minimal.

---

## 11. Secrets & env
`.env` (gitignored) locally and GitHub Actions secrets in CI:
```
FOOTBALL_DATA_TOKEN=
API_FOOTBALL_KEY=
YOUTUBE_API_KEY=        # optional
CLOUDFLARE_API_TOKEN=   # only if deploying via wrangler from Actions
CLOUDFLARE_ACCOUNT_ID=
```
Commit a `.env.example`. Never log keys. Never put keys in anything under `public/` or `src/`.

---

## 12. Build phases (each one ends deployed and usable)

0. **Probe**: §5.4 → `docs/sources.md`, provider per competition decided. *(No UI yet.)*
1. **MVP**: football-data.org only → Tier A tables + "this week" list, deployed to the subdomain behind Cloudflare Access, GitHub Actions cron working.
2. **History & trends**: daily snapshots, form, trend arrows, importance sorting, scorers/assists chart.
3. **PT TV**: rights map + overrides + "other countries" links.
4. **Highlights**: YouTube RSS accumulation + matching.
5. **Gaps**: Tier B (Scotland), Tier C (UEL/UECL, cups, Libertadores), Tier N (national teams + qualifiers) via API-Football/ESPN.
6. **Calendar view + ICS feed** (§9).
7. *(Optional)* settings UI, season backfill for trends, extra leagues.

## 13. Commands (to be created)
```
pnpm dev          # Vite dev server using whatever is in public/data
pnpm probe        # source coverage check
pnpm ingest       # fetch + normalize + derive → public/data, data/history
pnpm test         # vitest (no network)
pnpm lint         # biome check
pnpm build        # vite build
```

## 14. Conventions
- Commits: small and descriptive. Data-refresh commits from CI use the prefix `data:` so they're easy to filter out of history.
- No `any`. Use zod schemas for all external JSON.
- Functions that touch the network live only in `providers/`. Everything else is pure and tested.
- When unsure about a football fact (rights holder, competition format, season dates), **don't hardcode it**. Put it in config with a `# verify` comment and tell the owner.
