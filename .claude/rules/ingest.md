---
paths:
  - "scripts/**/*.ts"
---

# Ingestion and providers
Node scripts (run with `tsx`) that fetch providers and write the snapshot the UI reads.

- **Only `scripts/*/providers/`, `scripts/probe/` and R2 (`scripts/lib/r2.ts`,
  `scripts/data/`) touch the network.** Everything else is pure and tested.
- **The live snapshot is in R2**, not git: CI runs `pull-data` first and fails without it
  (an ingest with no previous snapshot would lose stale data), then `push-data` only after a
  good write. `generatedUtc` moves only when data changes; `checkedUtc` on every run.
- **Provider quirks stay in `providers/`**: they return the canonical model in
  `src/model.ts`; nothing downstream sees a provider's JSON shape.
- **Validate every response with zod.** A failed validation is a provider failure, never
  a crash.
- **One provider failing never fails the run**: keep its previous output, mark it
  `stale: true` with `lastSuccessUtc`, and carry on. Never overwrite last-good data with
  an empty or partial result.
- **Throttle**: football-data ≥ 6.5 s between calls; API-Football tracks
  `x-ratelimit-requests-remaining` and hard-stops at 90 used per UTC day.
- **TheSportsDB** (`providers.thesportsdb`, cups ESPN lacks): 2.5 s between calls; rounds
  from config `round_sizes` in kickoff order; teams by exact name (`resolveTeamByName`).
  Any surprise (more matches than `round_sizes`, unknown status) fails, keeping last-good data.
- **ESPN scoreboard ranges are by month** (`?dates=YYYYMM`, always `&limit=1000`: 100 by
  default); a day range returns 400. `espn_qualifying` phases come first, ids `qualifying-…`.
- **"Active" comes from fixtures in the window**, never from the season label: idle
  competitions report their last edition. An inactive Tier N one is refetched only every
  `national_refetch_days` and skips the assists backfill (ESPN `/statistics` instead).
- **Team identity**: canonical id is a slug (`fc-porto`). Priority teams map provider ids
  and aliases in `config/teams.yaml`; others get a slug from the normalized name. Log every
  unresolved or ambiguous name to `docs/unmatched-teams.md`; never fuzzy-match silently.
- **Form is computed from matches** (`form.ts`), so ESPN is fetched month by month from the
  season start; never read a provider's `form` field. A Tier C cup has no table, form or
  leaders; once it has phases only the window's months are fetched (`cupMonths`), earlier
  rounds carry over within the same season label (`carryOverPhases`), and its season is
  refetched once while a finished ESPN match lacks `redCards` (`needsFullHistory`; `--full-history` forces it for a run).
- **Movement arrows**, every run (`--local` too): `withMovement` re-sort (points, goal difference, goals scored), then stored ESPN tables (R2 `history/standings.json`) where they reach back. Needs `movement_days` ≤ week window past.
- **Rounds**: a match's round is its event's `season.slug`, not its date (`roundIdOf`); a
  round id (`quarter-final`, `4th-round`, or `group-stage` for every table phase, UI only) names config `rounds:` thresholds (`secondary_from`, `main_from`) and settings.
- **TV** (`tv.ts`, run on every match of the snapshot, carried-over ones too): PT is
  `tv-overrides.yaml` (confirmed) → `broadcasters-pt.yaml` (likely) → none; UK/ES/US is the
  provider's own listing (confirmed; ESPN's are US-only) → `broadcasters-abroad.yaml` (likely).
- **Highlights**: each channel's long-form uploads feed (`UULF…`, no Shorts) merges into
  `data/highlights.json` (`keep_days`); matching runs in `applyConfig` (a new `teams.yaml`
  alias applies with `--local`); `highlight-overrides.yaml` (match id → video id) wins. Both
  teams named, posted within `max_hours_after_kickoff`; a video fitting two matches goes to
  neither; then a looser pass (folded spellings, one distinctive name word) for bare matches.
  Never `search.list`; Data API if `YOUTUBE_API_KEY` (paged to `keep_days`), else RSS (15).
- **Leaders are counted by us** (`/statistics` lags a day+) from `data/goals/<id>.json`
  (`goalStore.ts`); older summaries are backfilled (`BACKFILL_RUN_BUDGET` a run in all, inside the 30-min job; stops at a failed
  request); `espn_assists: false` skips them; `qualifying_rounds` never count; a new season starts at 0.
- **`Snapshot.results`** (finished scores) is kept only for leagues whose config `tiebreak` is
  `head-to-head`, for the browser's live tables; stale, kept and `--local` runs carry it over.
- **Fetch only what changed** (`args.ts`): a config-only change is `--local` (no network;
  `applyConfig`, which every mode ends in); a new competition is `--competitions <id>`; a new
  kind of data gets its own `--only <kind>` entry on the previous snapshot. Never a full fetch unasked.
- **Schedule** (`ingest.yml`): `scripts/schedule/plan.ts` decides each run from the snapshot
  alone, including any configured competition missing from it; change its windows only if asked.
