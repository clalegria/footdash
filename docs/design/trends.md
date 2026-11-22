# Trends and importance
Deterministic, unit-tested; every threshold and weight lives in config, not code.

## Form and trend (league tables)
- DECIDED: **form** = last 5 league results, computed from matches (provider `form` can't
  be trusted).
- DECIDED: `ppgRecent` = points per game over the last 5 league matches; `ppgSeason` =
  season PPG; `posDelta7` / `posDelta28` = position 7 / 28 days ago − today, from
  `data/history`.
- DECIDED: ▲ if `ppgRecent − ppgSeason ≥ +0.4` or `posDelta28 ≥ +3`; ▼ if `≤ −0.4` or
  `≤ −3`; otherwise ▬.
- DECIDED: no position sparkline on the dashboard (owner, 2026-11-22). OPEN: whether the
  competition page gets one from history.
- PROPOSED: backfill history by replaying the season's results, removing the cold start.

## Importance score (week view sort)
Additive, seed weights:
- +50 a favourite plays · +20 a followed team plays · +10 Tier A
- +15 both teams in the top 4/6 · +10 knockout match · +25 final
- +10 configured derby pair · +5 six-pointer (within 3 pts, near the top or bottom)
