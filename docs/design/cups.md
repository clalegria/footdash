# Domestic cups
Each Tier A league's card switches to its country's cups (a dropdown, then the same phase
browser as Libertadores), and settings offers every round of every cup. Handoff from the
2026-11-29 session; pushed 2026-11-30.

## Built
- Config: 8 new Tier C cups (EFL Cup, Community Shield, Supercopa, Supercoppa,
  DFL-Supercup, Trophée des Champions; Taça da Liga and Supertaça from TheSportsDB);
  `cups:` on each Tier A league; `rounds:` keyed by
  round id (finals main, QF/SF secondary; one-match supercups `final` only).
- Model: `Competition.rounds`, `Competition.hostId`, `Phase.round` (round id); `KnockoutStage` is gone.
- Ingest: Tier C fetched; round from the event's `season.slug` (`roundIdOf`); a cup fetches
  its whole season once, then the window, carrying earlier rounds' matches forward.
- Settings: tabs (Display · Teams · Cup rounds); one line of round chips per competition.
- Card: trophy button, cup `<select>`, `PhaseBrowser` shared with Libertadores; hosted cups
  get no column and count as secondary in the calendar (2026-11-30), whatever their host's view.

- 2026-12-06: Tier B cups from ESPN: KNVB Beker and Johan Cruijff Schaal (Eredivisie),
  Scottish Cup and League Cup (Scottish Premiership), Copa do Brasil and Supercopa do Brasil
  (Brasileirão; never the state championships). No PT TV or highlights for them yet.

## To do, in order
1. **Trophy button disabled until the cups are ingested**: done 2026-11-30 (all 12 cups and
   the four European/Libertadores competitions).
   PROPOSED: while a league has no cup data, give the disabled button a tooltip saying so.
2. **Check it live**: one `screenshot-checker` run (desktop + phone) on the cups view
   (dropdown, phase bar, ties) and the settings rounds tab. The cup bar and phase bar take
   two bar heights from the table; check it isn't too cramped, and that the phone width has no horizontal scroll.
3. **First-run cost**: about 50–150 `/summary` calls (assists) for cup matches in the week
   window, mostly Coupe de France (~100 amateur matches a month). OPEN: if that's too many, skip
   summaries for Tier C in `planGoalDetails` and keep the scoreboard scorers.
4. **PT TV for cups**: researched 2026-11-30 and in `broadcasters-pt.yaml`, all `# verify`;
   the owner confirms them. Weak: Supercopa, Supercoppa, DFB-Pokal, DFL-Supercup; none found
   for the Trophée des Champions. **Highlights for cups**: Coppa Italia (Serie A channel) and DFB-Pokal (German Football channel) done; the other cups still to do.

## Open
- Mini cards (Tier B leagues in the secondary view) get no cups button, so a Tier B
  league's cups show only once it is moved to main, and in the calendar. OPEN: cups in minis.
- Belgian, Greek and Austrian cups: TheSportsDB only, if `eventsround.php` reaches the later
  rounds ([sources](../sources.md)). Turkish Cup: no free source.
- Legend wording in the rounds tab ("plain = none, bar = secondary, shaded = main"); the owner may reword it.
- A new edition with nothing played still shows the previous edition's phases (`keepPhases`), by design.
- Calendar lines of a cup use the country flag, so they look like the league's; the
  tooltip names the cup. OPEN: show the cup's code instead.
