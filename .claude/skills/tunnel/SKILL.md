---
name: tunnel
description: Launch or restart the public trycloudflare.com tunnel so the owner can see a change. Holds the mishaps from earlier launches; read it before running `pnpm tunnel`, and add to it when a launch goes wrong in a new way.
---

# Tunnel
`pnpm tunnel` builds this checkout and serves it with `vite preview` behind a Cloudflare quick
tunnel. It shows what is on disk, so restart it after every change.

## Known mishaps
Update this list whenever a launch trips on something new, and drop a mishap once it's fixed.
- **It never exits**: launch it with Bash `run_in_background`, then wait for the address
  (`until grep -qE "trycloudflare.com|error|failed" <output file>`). To restart, TaskStop the
  old task first; the old address stops working.
- **Old servers linger**: stopping the task leaves its `vite preview` running, so each restart
  takes the next port up from 4173 ("Port N is in use…").
- **The local port isn't printed**: it is one above the last "Port N is in use" line, or 4173
  when there is none.
- **Stale data shows nothing new**: the page reads `public/data/dashboard.json`. If the change
  is in what the ingest writes, the local file lacks it; fetching ESPN needs the owner's yes,
  so offer `--competitions a,b` for one or two leagues rather than a full ingest.
- **Playwright isn't found from the scratchpad**: when a headless check is really needed (the
  owner usually just looks), run the Node script from the repo root with
  `NODE_PATH=./node_modules node <script>`.
