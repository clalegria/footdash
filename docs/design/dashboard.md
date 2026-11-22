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

## Readings to confirm with the owner first
- PROPOSED: "the 6 leagues" = Tier A's domestic leagues (PL, La Liga, Serie A, Bundesliga,
  Ligue 1, Liga Portugal). OPEN: where the Champions League goes (a 7th table, or only in
  the calendar).
- PROPOSED: scorers and assists are per league, under each league's table.
- PROPOSED: "vague interest" leagues = Tier B (Eredivisie, Scottish Prem, Brasileirão,
  Championship).
- OPEN: "a few days" = how many each way (e.g. −3…+4 so one week fits one row of 7 days)?
- OPEN: "recent trend chart" = position sparkline over the season, last-5 form, or both?

## Next session (handoff 2026-11-22)
**Last session**: CLAUDE.md trimmed to the fun-football-careers doc rules, with AGENTS.md
and the subagents set up (`3277c43`); theme + PT/EN toggles recorded (`4bcb638`). Mockup v1
published at https://claude.ai/artifact/5Jwv5ouwc2r1HKWSTwM1At. Its source is
`docs/design/mockups/v1.html`, a single HTML page in plain JS with invented data frozen at
Sun 22 Nov 2026 09:00. It has three tabs (this-week lists, calendar grid, Liga Portugal
table). The owner said it is **not what they expected**: it was list-first, one view at a
time.
**Do, in order**:
1. Confirm the readings above with the owner (one AskUserQuestion), then record the
   answers here as DECIDED.
2. Build mockup v2 as a new file `docs/design/mockups/v2.html` from v1: keep its tokens,
   fonts, toggles, i18n dictionary, Madeira time helpers and the importance and trend logic.
   Replace the layout with the desktop dashboard above (laid out for ~1440×900, with no
   page scroll if it fits). Invent plausible sample data for all 6 leagues and Tier B, and
   label it as sample data.
3. Publish it to the **same artifact URL** (Artifact `url` = the link above, read it first)
   so the owner keeps one link. Load the `dataviz` skill before drawing the trend charts.
4. Propose a phone layout (OPEN above) and agree it before building it.
5. When agreed, move the decided layout into `product.md` UI and delete what is settled here.
