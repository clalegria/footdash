# Domestic cups
Each Tier A league's card switches to its country's cups (a dropdown, then the same phase
browser as Libertadores), and settings offers every round of every cup. Handoff from the
2026-11-29 session; committed 2026-11-29 (`288ae28`).

## Built
- Config: 6 new Tier C cups (EFL Cup, Community Shield, Supercopa, Supercoppa,
  DFL-Supercup, Trophée des Champions); `cups:` on each Tier A league; `rounds:` keyed by
  round id (finals main, QF/SF secondary; one-match supercups `final` only).
- Model: `Competition.rounds`, `Competition.hostId`, `Phase.round` (round id); `KnockoutStage` is gone.
- Ingest: Tier C fetched; round from the event's `season.slug` (`roundIdOf`); a cup fetches
  its whole season once, then the window, carrying earlier rounds' matches forward.
- Settings: tabs (Display · Teams · Cup rounds); one line of round chips per competition.
- Card: trophy button, cup `<select>`, `PhaseBrowser` shared with Libertadores; hosted cups
  get no column and follow their host's view in the calendar.

## To do, in order
1. **Push** `288ae28` (the owner runs it).
2. **Trophy button disabled until the cups are ingested**: done locally on 2026-11-30 (all 12
   cups and the four European/Libertadores competitions); live once pushed and the cron runs.
   PROPOSED: while a league has no cup data, give the disabled button a tooltip saying so.
3. **Check it live**: one `screenshot-checker` run (desktop + phone) on the cups view
   (dropdown, phase bar, ties) and the settings rounds tab. The cup bar and phase bar take
   two bar heights from the table; check it isn't too cramped, and that the phone width has no horizontal scroll.
4. **First-run cost**: about 50–150 `/summary` calls (assists) for cup matches in the week
   window, mostly Coupe de France (~100 amateur matches a month). OPEN: if that's too many, skip
   summaries for Tier C in `planGoalDetails` and keep the scoreboard scorers.
5. **PT TV and highlights for cups**: rights per cup go in `broadcasters-pt.yaml` with
   `# verify`. The owner confirms them; never guess them.

## Open
- Taça da Liga and Supertaça are not on ESPN (`docs/sources.md`). OPEN: add API-Football for
  them (needs `API_FOOTBALL_KEY`; whether its free plan reads the current season is untested).
- Legend wording in the rounds tab ("plain = none, bar = secondary, shaded = main"); the owner may reword it.
- A new edition with nothing played still shows the previous edition's phases (`keepPhases`), by design.
- Calendar lines of a cup use the country flag, so they look like the league's; the
  tooltip names the cup. OPEN: show the cup's code instead.
