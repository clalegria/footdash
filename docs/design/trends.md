# Trend arrows
A ▲ ▼ ▬ beside each team's form in the league tables. Deterministic, unit-tested; every
threshold lives in config, not code. Form itself is built (`scripts/ingest/form.ts`).

- DECIDED: `ppgRecent` = points per game over the last 5 league matches; `ppgSeason` =
  season PPG; `posDelta28` = position 28 days ago − today, from `data/history/`.
- DECIDED: ▲ if `ppgRecent − ppgSeason ≥ +0.4` or `posDelta28 ≥ +3`; ▼ if `≤ −0.4` or
  `≤ −3`; otherwise ▬.
- PROPOSED: build the past positions by replaying the season's results (already fetched),
  so there is no 28-day cold start and `data/history/` may not be needed at all.
