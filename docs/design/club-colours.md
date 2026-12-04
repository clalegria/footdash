# Club colours
Every club name wears its colour; the picked club's row and chip are filled with it.
Mockup: `docs/design/mockups/club-colours.html` (open it in a browser; pick a club, flip the theme).

## Data
- DECIDED: the colour is ESPN's team `color` (hex, no `#`) only, never `alternateColor`,
  which is an away-kit colour and does not suit some clubs. Every Primeira Liga and Premier
  League club has one (`/sports/soccer/{league}/teams`, checked 2026-12-04).
- PROPOSED: `Team.colour?: string` (`#rrggbb`) in `src/model.ts`, set by the ESPN
  normalizer; `color: z.string().optional()` in the ESPN schema. A club with no colour
  (TheSportsDB-only cup sides) shows a plain name.
- PROPOSED: a per-club override in `config/` for a colour the owner finds wrong.
- OPEN: whether the scoreboard and standings team objects carry `color` (our fixtures are
  trimmed, so they don't show it). If not, one `/teams` call per league per ingest. Check
  with one recorded call, then record a fixture.

## Display
- DECIDED: every club name on the dashboard sits on a rounded wash of its colour, strong
  at the left and fading out to the right, at the mockup's "strong" level (colour mixed in
  at 68%→14% on the dark theme, 48%→10% on the light).
- DECIDED: the picked club (team filter) has its table row and filter chip filled with its
  colour, text black or white by contrast; its own name in that row has no wash.
- DECIDED fix 1: when the colour's contrast with the card is under 1.6 (white on the light
  theme, black on the dark), the row and chip fill with the theme's text colour instead,
  with card-coloured text. An unpicked wash in that case gets a hairline outline.
- DECIDED fix 2: every picked row and chip is bold, with a bar at its left edge (4px row,
  3px chip) in the row's text colour.
- OPEN: "everywhere" beyond tables and calendar matches: cup ties, leaders, phone layout,
  the settings team list.
