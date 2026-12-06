# Domestic cups
Each league's card switches to its country's cups; settings offers every round of every cup.
Built and live since 2026-11-30 (Tier B cups 2026-12-06); what's left:

## To do, in order
1. PROPOSED: while a league has no cup data, give the disabled trophy button a tooltip saying so.
2. **Check it live**: one `screenshot-checker` run (desktop + phone) on the cups view
   (dropdown, phase bar, ties) and the settings rounds tab. The cup bar and phase bar take
   two bar heights from the table; check it isn't too cramped, and that the phone width has no horizontal scroll.
3. **PT TV for cups**: researched 2026-11-30 and in `broadcasters-pt.yaml`, all `# verify`;
   the owner confirms them. Weak: Supercopa, Supercoppa, DFB-Pokal, DFL-Supercup; none found
   for the Trophée des Champions. **Highlights for cups**: Coppa Italia (Serie A channel) and DFB-Pokal (German Football channel) done; the other cups still to do.

## Open
- Belgian, Greek and Austrian cups: TheSportsDB only, if `eventsround.php` reaches the later
  rounds ([sources](../sources.md)). Turkish Cup: no free source.
- Legend wording in the rounds tab ("plain = none, bar = secondary, shaded = main"); the owner may reword it.
- A new edition with nothing played still shows the previous edition's phases (`keepPhases`), by design.
- Calendar lines of a cup use the country flag, so they look like the league's; the
  tooltip names the cup. OPEN: show the cup's code instead.
