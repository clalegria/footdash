# Open decisions

Questions waiting on the owner. Confirm before implementing; do not assume. When one is
settled, delete it here and record the outcome where it now applies (CLAUDE.md, config,
or a `.claude/rules/` file).

## GitHub repo: private or public?

Recommended **private**: the committed snapshots republish third-party data (§2.2). Cost:
Actions minutes count against the free 2,000/month; 4 ingest runs a day at ~3 min each
is ~360. alt-hist-race-sim is public, so this differs from the house default.

## Deploy trigger

alt-hist-race-sim deploys through Cloudflare's Git integration: every push to `main`
builds and goes live, CI or not. Here that includes each `data:` commit (~4/day), which
is what we want. The alternative is `wrangler deploy` from Actions after the checks pass.

## API keys

No football-data.org token or API-Football key yet. Until then the probe covers only
the keyless sources (ESPN site API, YouTube RSS).
