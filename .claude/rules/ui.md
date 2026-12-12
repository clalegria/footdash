---
paths:
  - "src/**/*.ts"
  - "src/**/*.tsx"
---

# Web app
The Vite React app that reads `public/data/*.json`. Page design: `docs/design/product.md`.

- **Read only the canonical model** (`src/model.ts`), never a provider's shape.
- **Times**: convert UTC to `Atlantic/Madeira` only through `src/lib/time.ts`; 24h clock.
- **Every label comes from the PT/EN dictionary**, never a literal in a component; dates
  follow the language too. PT is the default.
- **Theme**: palettes on `data-theme`, their family on `data-tone` (light or dark). Dark is
  plain `:root`, light-family tokens sit on `:root[data-tone="light"]`, every other palette
  overrides on its own `[data-theme]` (never a nested `@theme`). Rules that differ by family
  test `data-tone`, never a palette id. A blocking script in `index.html` sets both before
  first paint (default light). Chosen on /settings (Display), not in the header.
- Remembered choices go in `localStorage`, every access in try/catch.
- **Mobile-first.** Check a layout at phone width before desktop.
- **Never fetch a provider from the browser**, except `src/live/`: one keyless ESPN check per
  page load, at most every 5 minutes, whose result is applied to the snapshot as canonical
  `Match` fields; components never see ESPN's shape. No keys, no other third-party API.
- **Live tables**: `src/live/table.ts` adds the live check's scores to the standings in the
  browser (`StandingRow.live`); the order follows config `tiebreak` (head-to-head uses
  `Snapshot.results`), approximately, and only places the teams playing: the rest keep
  ESPN's order. Live scores and live tables are each switched off on
  /settings.
- A "likely" channel (rights map) renders differently from a confirmed one. UK/ES/US
  channels show on hovering the PT channel and in an opened fixture; the all-goals toggle
  never opens a fixture's TV panel.
- Show staleness: a `stale` source, or a check over 2 h old, puts one warning in the footer and an amber icon in the header, never header text that could wrap the bar (never names a provider).
- **Club colours** (`Team.colour`, ESPN's main `color` only): only the picked club (row, chip,
  calendar pill), a table leader's edge bar and the goals/assists lines; never on every name
  (too busy). A colour that vanishes into the card keeps it with a text-coloured outline,
  the same everywhere. Turned off on /settings by stripping `colour` from the teams in `routes/index.tsx`, never per component.
- Charts stay minimal: load the `dataviz` skill before writing one.
- A user-visible change adds a plain line to `src/lib/whatsNew.json` (newest day first, one entry per day; each item has `en` and `pt`); the About page shows it.
- Routes are TanStack Router file routes in `src/routes/`; `routeTree.gen.ts` is generated,
  never edited.
- **Target current browsers only.** The LG TV (Chrome 87) is no longer a target (owner,
  2026-12-11); modern CSS and `Intl` are fine. The legacy bundle in `vite.config.ts` and the
  error overlay in `index.html` are leftovers from it.
