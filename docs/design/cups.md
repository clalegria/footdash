# Domestic cups
Each Tier A league's card switches to its country's cups (a dropdown, then the same phase
browser as Libertadores), and settings offers every round of every cup. Handoff from the
2026-11-29 session; the code below is in the working tree, **not committed yet**.

## Built (uncommitted; typecheck, 40/40 test files, lint green)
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
1. **Commit and push** (the owner runs it):
   `git add -A`, then
   `git commit -m "feat: domestic cups and supercups in their league's card, every cup round in settings, settings tabs" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`,
   then `git push`.
2. **Bug: the trophy button is always disabled.** Cause: the snapshot has no Tier C cups
   (never ingested), so every league gets `cups = []` (`LeagueTable.tsx`, `disabled={cups.length === 0}`).
   Fix: ingest the cups. Ask the owner first, since it calls ESPN: `pnpm pull-data`, then
   `pnpm ingest --competitions <the 12 cup ids>,champions-league,europa-league,conference-league,libertadores`
   (the last four fill `rounds`, so settings shows the UECL play-off and last 16). Or push and
   let the hourly cron do it. PROPOSED: while a league has no cup data, give the disabled
   button a tooltip saying so, instead of a silent grey button.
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
