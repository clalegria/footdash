# footdash

A personal football dashboard that answers one question: **what's going on this week?**
League tables with movement arrows, results and fixtures, the Portuguese TV channel for each match,
and highlights, for the competitions I follow. Live at
[footdash.clalegria.dev](https://footdash.clalegria.dev).

## How it works
There is no server and no database:

1. A GitHub Actions cron (`.github/workflows/ingest.yml`) runs a full ingest daily and,
   hourly, only what the match calendar says is due.
2. The ingest fetches the providers, validates every response with zod, normalises it into
   one canonical model (`src/model.ts`) and writes a single JSON snapshot to Cloudflare R2.
3. A small Cloudflare Worker serves that snapshot at `/data/`, next to the static React app.

A provider that fails never loses data: the last good snapshot stays live and is marked
stale. Settings and football facts (TV rights, competition tiers, favourite teams) live in
hand-edited YAML under `config/`. Highlights and goals are kept in git under `data/`.

## Stack
TypeScript (strict), React + Vite + Tailwind, TanStack Router, zod, date-fns, Vitest
(tests run against recorded provider fixtures, never the network), Biome, pnpm,
Cloudflare Workers + R2.

## Built with AI agents
I'm an IBM i (RPGLE/SQL) developer, not a web developer. I built this by directing Claude
Code: I owned the product, the data model and the decisions, and the agents wrote the code.
`CLAUDE.md` holds the project's rules, and `AGENTS.md` says how work is split: a
stronger model plans and reviews, a faster one implements, and a lighter one searches.

## Running it
```
pnpm install
pnpm pull-data   # the live snapshot into public/data/
pnpm dev
```
Other commands are listed in `CLAUDE.md`.

## Data
Match data comes from ESPN's public site API, which is unofficial and undocumented, with
TheSportsDB for two Portuguese cups and YouTube for highlights. This is a non-commercial
personal project and isn't affiliated with any of them. All match data belongs to its
respective owners.

## License
All rights reserved — see `LICENSE`. The code is public to read, not to reuse.
