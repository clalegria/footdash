# Settings redesign
/settings, reworked so your picks are visible at a glance and each control fits what it
sets. Built in parts. A part that ships moves into `docs/design/product.md` or a rule and
is deleted here.

## Cup rounds tab
- DECIDED (2026-12-11): per competition, "Secondary from [round ▾] · Main from [round ▾]",
  each with an "off" option. A round counts as secondary or main from the chosen round on,
  and main wins where the two overlap. A competition with one round (a supercup) gets one
  none / secondary / main control. Groups (UEFA, countries, national) are folded.
- DECIDED: per-round exceptions go (e.g. a main semi-final with a final that isn't main).
  Every default in `config/competitions.yaml` already has this shape, so `rounds:` there
  can become the two thresholds. A browser's stored chips convert once: each threshold
  becomes the earliest round at that tier.

## Display tab
- PROPOSED (mockup first): three groups. Appearance holds theme swatch cards, zoom and
  club colours. Layout holds table columns and calendar days as − n + steppers, plus
  compact tables. Live holds a live scores switch, with live tables indented under it and
  greyed out while live scores is off. Each hint becomes a muted line under its label.

## Page shape
- PROPOSED (mockup first): Teams becomes the first tab. On desktop a left sidebar replaces
  the tabs; on a phone the tabs stay. `?tab=` links keep working.

## Competitions, and the calendar
- OPEN: a Competitions section lists each league as main or secondary, with its order. The
  deeper problem: some screens can't fit 7–8 main columns, but moving a league to
  secondary also takes its matches out of the unfiltered calendar. Which tables view a
  competition sits in should be separate from whether its matches show in the calendar.
  Design that before building the section.

## Dashboard shortcut
- OPEN: a "★ Main / Secondary" action on a picked club on the dashboard, only if it can
  be very subtle; the dashboard is already crowded.
