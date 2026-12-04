# Dashboard layout
The home page. Supersedes the "Home" list layout in `product.md` for desktop. Baseline:
mockup v2, `docs/design/mockups/v2.html`, live at
https://claude.ai/artifact/5Jwv5ouwc2r1HKWSTwM1At (sample data, frozen at Sun 22 Nov 09:00).

## Desktop (DECIDED, owner approved v2 as the baseline, 2026-11-22)
- **One screen, no page scroll** at ~1440×900. Theme and PT/EN toggles top right; a
  footer line with the last check time.
- **Top half**: 7 equal columns: Liga Portugal, PL, La Liga, Serie A, Bundesliga,
  Ligue 1, Champions League. Each is the full table with only `#`, team (short name),
  games played, points and **last-5 form** (up tick W, dot D, down tick L; shape carries
  the meaning, colour backs it). No position sparkline: the owner removed it.
- Cut lines under the European places and above relegation come from config. Every table
  shows all its rows; a table is at most header + 20 rows tall and scrolls inside that
  (sticky header), so the 36-team UCL scrolls and 20-team leagues do not.
- A league header is the competition flag (`flag` in config; `eu` = the European flag)
  and its name, with no season. A European competition has a blue-tinted header, a
  CONMEBOL one a gold-tinted one. Its buttons: the country's cups (domestic leagues'
  full cards only; the trophy turns the card into a cups view, "Ver tabela" turns it back,
  not remembered): a small dropdown picks the cup (opening on the one with the match nearest
  to now), under it the same phase bar and ties or table as Libertadores. A cup is a
  competition with `hostId`: it never gets a column or mini card of its own, and its
  matches in the calendar follow its league's view. Filter the calendar to that competition
  (or to the cup shown; one at a time, not remembered); and a menu to swap it left/right in its view or move it between main and
  secondary (main keeps 1 to 8; remembered).
- DECIDED (2026-11-23): every team row in a table (full tables and mini cards) is a button.
  Clicking it filters the calendar to that team's matches, home or away; clicking it again,
  the chip "Team ✕" at the right of the divider above the calendar, or Escape clears it. One
  team at a time, not remembered, exclusive with the competition filter (choosing either
  clears the other). A chosen team shows all its matches in the snapshot window, ignoring
  the all / main / main+secondary filter and the secondary-view rule; the arrows still stop
  at the snapshot's first and last day. The team's row is highlighted in every table it is in.
- DECIDED (2026-11-23): a finished match with goals opens a block under it (minute, scorer
  surname with a.g./g.p. tags, assist; away goals indented) on click, Enter or Space. The ball
  button in the left rail opens or closes all of them (remembered); single clicks flip one
  relative to that and are cleared by the button. 0-0 or no goals: not clickable.
- DECIDED (2026-11-23): the tables area has three views, switched from the top of the left
  rail and remembered: **main clubs** (Tier A by default), **secondary clubs** (UEL and
  UECL as full columns, then Tier B as mini cards: top 5, one scorer, one assister,
  stacked, as many columns as the "table columns" setting, 7 by default; main competitions
  beyond it overflow here, first) and **national teams** (Tier N; empty until ingested).
  The starting view per competition is `view` in config.
- DECIDED (2026-11-23): the view decides the shape, not the tier. In the main and national
  views every competition is a full table with top-3 leaders (a Tier B league moved to
  main becomes full). In the secondary view leagues are mini cards and cups (UEL, UECL)
  stay full; moving a league down turns it into a mini card.
- DECIDED (2026-11-23): "Mais espaço para os jogos" never makes the tables area taller than
  one league header plus 5 rows, in any view. Mini cards hide their leaders; a stack of
  minis shares that height equally and each table shows only the rows that fit (the leader), with no scroll.
- The top bar shows no time unless something is wrong: "Dados de Sáb 21 Nov, 14:05 · atualização falhou"
  (a source is stale) or "· verificação em atraso" (no check for 2 h). No refresh button for now. A leader row's tooltip reads
  "Kylian Mbappé (Real Madrid), 13 golos".
- Under each table, **top-3 scorers and top-3 assists** side by side.
- **Bottom half**: a calendar of **−3 … +3 days** (today in the middle, with a "now"
  marker), one line per match: kick-off (not on past days), competition flag (the code when it has none), teams (a finished match as "Liverpool 4–0 Man Utd"; its tooltip reads "Liverpool 4–0 Man Utd · competition · round"), PT channel or
  ▶ highlight. Busy days scroll inside their cell. Each line is shaded by the pair of teams: main-interest
  teams strongest, secondary quieter, the rest near-grey (five levels, main v main to
  neither); days before today list the highest level first; a three-way filter (three icon buttons in the left rail beside the calendar) shows all, main only, or main + secondary. Knockout rounds per cup are a setting (settings, "Cup rounds" tab: every round of every cup, one line per competition, a chip per round that cycles none, secondary, main; defaults in `config/competitions.yaml` `rounds:`): a round set to main counts as a main-interest match, one set to secondary as a secondary-interest match, whoever plays, and either bypasses the secondary-view rule below. Tier B dimmed. Matches of competitions in the secondary tables view are left out, unless a chosen team (main or secondary tier) plays, the match is in a main or secondary round, or the calendar is filtered to that competition. The calendar is full width.
- DECIDED (2026-11-23): a small arrow in the first day's header moves the window one day
  earlier, one in the last day's header one day later; not remembered, a reload recentres
  on today. "Today", past days and the "now" marker follow the real date, not the window.
  An arrow is disabled once the window's edge day reaches the snapshot's first or last
  match day (all matches, before any filter).

## Phone
DECIDED (2026-12-02), below 560px wide; wider screens (tablets, a phone on its side) keep
the wrapping desktop layout.
- **One screen, no page scroll**: the header, the top half (tables), the "Mais espaço para
  os jogos" bar, the bottom half (one day), the footer. The top half is a bit taller; a full
  table scrolls inside its page with its leaders pinned under it, always visible. The bar
  shrinks the top half as on desktop.
- DECIDED (2026-12-02): the old 110% is the new 100% everywhere, a bit more on phones; on a
  touch screen the ▶ links and card header buttons get finger-sized hit areas.
- DECIDED (2026-12-04): a card's expand button opens a popup of a fixed size, anchored to the
  top, so tabs, goals and phases never resize or move it. A league has tabs Table (every
  column, phases for cups and tournaments), Players (full goals and assists lists, each line
  with its club's edge bar) and Matches (its calendar lines by day, with the goals button); a
  tab shows only with content. A cup shown in the card opens its phases alone. Unlike card
  rows, popup rows are not buttons.
- A mouse drags either strip like a swipe (a desktop window narrowed to phone width).
- **The left rail stays a vertical column**, as on desktop: the view buttons beside the top
  half, the interest filter and goals buttons beside the bottom half.
- **Top half: one page per column of the current view**, swiped sideways (CSS scroll
  snap: the browser does the finger tracking and snapping). A full competition is one page
  (its table scrolls inside it); in the secondary view minis stack two per page (one in matches mode).
  It opens on the first one (Liga Portugal in main) and **wraps around** both ways. Dots
  show the page. No arrows.
- **Bottom half: one page per day**, swiped sideways, opening on today, from the snapshot's
  first to last match day (no wrap). No arrows; away from today the header has the
  centre-on-today button, and a reload goes back to today.
- A team or competition filter turns the bottom half into one vertical list of that
  filter's matches, grouped by day and scrolled to today; clearing it goes back to the days.
- Nothing that needs hover (the UK/ES channels, leader tooltips) has a phone version for now.

## Phase 1 status (2026-11-22)
- DECIDED, the MVP cut: 7 tables with form computed from matches, top-3 goals and
  assists, the calendar with scores and kick-offs. Tier B slots stay empty until their
  phase.
- BUILT: `pnpm ingest` and the dashboard; it fits 1440×900 with real data.
- DECIDED: leaders show surnames (`surname()` in `src/lib/dashboard.ts`); a live match
  shows "agora" / "now", never a score, and so does a scheduled one within 2h of
  kick-off (the snapshot is hourly; `withClockStatus()`); team names are ESPN's.
- OPEN: calendar team names truncate; "UEFA Champions League" wraps in its header;
  `hidden_competitions` (teams.yaml) is not applied by ingest yet.
- DONE: private repo `clalegria/footdash`, `main` pushed (2026-11-22). No `gh` CLI on
  the owner's PC; the repo was created through the GitHub API.
- NEXT (handoff), main agent only, ask before creating anything outside the repo:
  1. DONE (not yet run): `ingest.yml` and `wrangler.jsonc`. First run by hand (Actions →
     Ingest → Run workflow, mode full) to check ESPN answers from a GitHub runner.
  2. DONE (2026-11-24): Cloudflare Workers Git integration, live and public (no Access) at
     `footdash.clalegria.dev`.
