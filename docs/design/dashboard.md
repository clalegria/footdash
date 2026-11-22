# Dashboard layout
The home page. Supersedes the "Home" list layout in `product.md` for desktop.

## Owner's request (2026-11-22, in their words, condensed)
- DECIDED: desktop is **one page where almost all info is visible at once**.
- DECIDED: **top half** = league tables for the 6 leagues, each showing only position, team
  name, games played, points and a recent trend chart; **top 3 goalscorers and top 3
  assists below** them; a small area with a **very shortened table of the leagues of vague
  interest: only their top 3 teams**.
- DECIDED: **bottom half** = calendar of the **last few days and next few days**.
- DECIDED: the **phone version is different**: it can't show all this at once. OPEN: how.
- DECIDED (earlier): theme and PT/EN toggles stay top right.

## Readings confirmed (2026-11-22)
- DECIDED: "the 6 leagues" = Tier A's domestic leagues (PL, La Liga, Serie A, Bundesliga,
  Ligue 1, Liga Portugal), plus the **Champions League as a 7th table, same size**: its
  league-phase top rows with the qualification cut lines.
- DECIDED: top-3 scorers and top-3 assists are **per league**, under each league's table.
- DECIDED: "vague interest" leagues = Tier B (Eredivisie, Scottish Prem, Brasileirão,
  Championship), top 3 each.
- DECIDED: the calendar shows **−3 … +3 days**: today in the middle of one row of 7.
- DECIDED: the "recent trend chart" is **both** last-5 form dots and a position sparkline
  over the season.

## Next session (handoff 2026-11-22)
**Mockup v2** is live at https://claude.ai/artifact/5Jwv5ouwc2r1HKWSTwM1At (same link as
v1); source `docs/design/mockups/v2.html`, sample data from a seeded simulation, frozen at
Sun 22 Nov 2026 09:00. It fits 1440×900 with no page scroll: 7 table columns (form as
up/down ticks, position sparkline), top-3 scorers and assists side by side, a −3…+3 day
calendar whose busy days scroll inside their cells, and Tier B top 3s in a right sidebar.
- OPEN: calendar team names are cut off at ~160px per day: TLAs, two-line rows, or accept.
- OPEN: many sparkline endpoints show as rising or falling under the current trend
  thresholds; check against `trends.md` when building the real thing.
**Do, in order**:
1. Get the owner's feedback on v2 and fix it on the same file and link.
2. Propose a phone layout (OPEN above) and agree it before building it.
3. When agreed, move the decided layout into `product.md` UI and delete what is settled here.
