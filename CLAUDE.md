# CLAUDE.md
**footdash**: a personal football dashboard answering one question, "what's going on this
week?" Tables, trends, results and fixtures, PT TV channels and highlights for followed
competitions, at `footdash.clalegria.dev`. One user: Cláudio (`clalegria`).

- **The owner** is a senior RPGLE/SQL developer (IBM i), strong on data modelling and batch
  jobs, a beginner in TypeScript and web tooling, who vibe-codes and reviews lightly. Write
  boring, explicit code (no clever abstractions, no deep generics) and explain an
  architectural choice in 1–3 sentences when you make it.
- **Static snapshot site**: a GitHub Actions cron ingests providers into one JSON snapshot in
  Cloudflare R2, which a tiny Worker serves at `/data/` beside the static app, publicly
  (shared with friends; `noindex`). No server, no database; `data/` (highlights, goals) is in git. Design: `docs/design/product.md`.
- **Out of scope**: player/squad/transfer data, match stats (beyond a match's scorers,
  assists and red cards), betting, accounts. Live scores are only a one-off check on page
  load (`src/live/`), never polling.
  Link out to Zerozero or Transfermarkt instead.

## Commands
```
pnpm pull-data     # the live snapshot into public/data/dashboard.json, the table history into state/ (both gitignored)
pnpm dev           # Vite dev server on whatever is in public/data
pnpm probe         # provider coverage check → docs/probe/latest.md
pnpm tunnel        # a production build on a public trycloudflare.com address (needs cloudflared; restart after a change; pnpm tunnel:stop)
pnpm test          # Vitest, never the network
pnpm test:changed  # only the tests that import an uncommitted change
pnpm typecheck     # tsc for the app and for scripts/
pnpm lint          # biome check .
pnpm format        # biome check --write .
pnpm build         # vite build
pnpm screenshots [steps] [--phone --desktop --laptop --wide --light]  # the dashboard to PNGs in scripts/screenshots/out
```
`pnpm ingest` fetches ESPN into `public/data/dashboard.json` (the `Snapshot` in `src/model.ts`);
`--competitions a,b` fetches only those, `--only goals` only one kind of data, and `--local`
fetches nothing and re-applies `config/` (TV, favourites, follow, competition settings);
`--full-history` refetches every cup's whole season once (e.g. after an ESPN id is added to `teams.yaml`).

**Never run an ingest that calls ESPN unless the owner asks for one.** After a change to
`config/`, run `pnpm ingest --local`. `.claude/hooks/ingest-guard.mjs` asks the owner before
any other ingest.

## Invariants
- **Only providers touch the network** (`scripts/*/providers/`, `scripts/probe/`, R2 in
  `scripts/lib/r2.ts` and `scripts/data/`, and `src/live/`, the browser's live-score check
  of ESPN);
  everything else is pure and tested against recorded fixtures.
- **The UI reads only the canonical model** (`src/model.ts`); provider quirks never leave
  `providers/`.
- **A failed provider never loses data**: keep the last good snapshot, mark it stale.
- **Stored times are UTC ISO strings**; shown in `Atlantic/Madeira`, 24h. Labels and
  dates follow the PT/EN toggle (`Sáb 21 Nov` / `Sat 21 Nov`).
- **Never hardcode a season or an uncertain football fact** (rights, formats, ids): put it
  in `config/` with `# verify` and tell the owner.
- **Keys** live in `.env` (gitignored), Actions secrets and Worker secrets; never logged, never under
  `public/` or `src/`. `.env.example` lists them.

## Data sources
ESPN's site API is primary for every competition; TheSportsDB (free) only for the Taça da
Liga and Supertaça, which ESPN lacks; no fallback provider (a failed run keeps the last
snapshot); not API-Football (free plan has no current season). Findings, quirks and limits: `docs/sources.md`.

## Conventions
- Conventional commits (`feat:`, `fix:`, `chore:`, `test:`, `refactor:`, `docs:`), small;
  CI's snapshot commits use `data:`.
- TypeScript strict, no `any`; zod for every piece of external JSON, `yaml` for config.
- Dates through `date-fns` in `src/lib/time.ts`; the Madeira zone through plain `Intl` there.
- **Ask before adding a dependency** not in `package.json`; pre-approved: Radix primitives
  for shadcn/ui components. If pnpm's release-age policy rejects a version, take the
  previous stable one.
- Single package, not a monorepo. House style follows `../alt-hist-race-sim`.

## Docs
- `docs/ROADMAP.md` is what to build next; `docs/DECISIONS.md` is what to ask the owner
  about, not assume. Read both when picking up a roadmap item.
- `docs/design/` holds the product and dashboard specs, and the unbuilt parts of the cups
  design.
- `.claude/rules/*.md` hold subsystem rules, loaded by path. How to write any doc:
  `.claude/rules/docs.md`.
- A change that makes a doc wrong fixes it in the same commit.
- Which model does what, and when to use subagents (`.claude/agents/`): @AGENTS.md
