# Clean-up and refactor
Tidy-ups left from a code audit on 2026-12-15 (items 1–6, the TV leftovers, unused packages
and old conversions, are built). Each step changes no behaviour the reader sees; a step is deleted
from here once it is built.

## Conversions that have done their job
- Drop the round-tiers conversion in `src/lib/roundTiers.ts` (2026-12-11) after about
  2026-12-29.

## Tidying
7. PROPOSED: one `src/lib/storage.ts` with plain `readStored`/`writeStored` for the 13
   settings modules that repeat the same try/catch around `localStorage`.
8. PROPOSED: shared helpers in `scripts/lib/`: `DAY_MS` (5 copies), the UTC-to-the-second
   ISO format (6 copies), accent stripping (4 copies, two different `normalizeText`s).
9. OPEN: split `scripts/ingest/index.ts` (644 lines): the `--only` runs and the
   goals/leaders helpers into their own file. Later, if at all.

## Docs
10. PROPOSED: refresh or mark historical `docs/probe/latest.md` (2026-11-21); trim the
    football-data and API-Football sections of `docs/sources.md`; `.claude/rules/ui.md`
    says the app reads `public/data/` (pulled from R2); `docs/design/mockups/v1.html` is
    referenced nowhere; CLAUDE.md's commands lack `feeds`, `plan`, `push-data`, `push-feeds`.
11. OPEN: keep football-data and API-Football in the probe (and their keys in
    `.env.example`), or drop them?

## Checked and left alone
- Actions versions are recent; the cron lists in the workflow and the Worker are each
  other's fallback; `docs/unmatched-teams.md` holds deliberate clashes; scripts use plain
  UTC arithmetic, not `date-fns`; ~27 exports used only in their own file.
