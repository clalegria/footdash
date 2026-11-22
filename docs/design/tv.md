# TV listings
Which channel shows each match, Portugal first.

- DECIDED: PT channel resolves in order: `config/tv-overrides.yaml` (per match, shown as
  confirmed) → `config/broadcasters-pt.yaml` rights map with per-team exceptions (shown as
  "likely", italic) → "—".
- DECIDED: rights move every season; the map's seed values are all `# verify`.
- DECIDED: other countries are linked, never scraped: a "📺 other countries" link per
  match to a LiveSoccerTV search for "Home vs Away". OPEN: verify the URL pattern.
- DECIDED: provider broadcasts (ESPN's are US) may be shown, labelled by country.
