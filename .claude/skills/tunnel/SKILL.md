---
name: tunnel
description: Launch, restart or stop the public trycloudflare.com tunnel so the owner can see a change. Holds the mishaps from earlier launches; read it before running `pnpm tunnel`, and add to it when a launch goes wrong in a new way.
---

# Tunnel
`pnpm tunnel` builds this checkout and serves it with `vite preview` behind a Cloudflare quick
tunnel. It shows what is on disk, so restart it after every change: a new `pnpm tunnel` stops
the running one itself. Once the changes it showed are committed and pushed, stop it with
`pnpm tunnel:stop`: the link is public until then.

## Known mishaps
Update this list whenever a launch trips on something new, and drop a mishap once it's fixed.
- **It never exits**: launch it with Bash `run_in_background`, then wait for the address
  (`until grep -qE "trycloudflare.com|error|failed" <output file>`).
- **The background task times out after 30 minutes** by default, which kills only the shell
  (the tunnel stays up and public). Launch with `timeout: 7200000`, and still stop it with
  `pnpm tunnel:stop` when done.
- **On a restart, watch the new task's own output file**, never "the newest file" in the
  tasks folder: the replaced tunnel writes its exit there at the same moment, and a watcher
  picked up the old, dead address (2026-12-11).
- **TaskStop alone doesn't stop it** (Windows): it kills only the shell on top, and the
  tunnel keeps running, link still public. Always run `pnpm tunnel:stop` (it reads the ids
  the tunnel left in `footdash-tunnel.json` in the temp folder); TaskStop the task as well.
- **One tunnel per machine, across sessions**: a `pnpm tunnel` or `pnpm tunnel:stop` in
  another Claude session stops this one (they share the ids file). A tunnel that dies
  right after printing its address (then 502/530, `ELIFECYCLE`) was likely stopped that
  way: ask the owner before relaunching, or the sessions take turns killing each other.
- **Never kill processes by a command-line pattern**: the pattern also matches the shell
  running the kill, which dies halfway and leaves tunnels up (it happened). Use
  `pnpm tunnel:stop`, or exact process ids.
- **Chrome says DNS_PROBE_FINISHED_NXDOMAIN while curl gets 200**: Chrome cached the
  "no such name" from opening the link before Cloudflare published it. Tell the owner to
  clear `chrome://net-internals/#dns` (and flush sockets) and reload; don't restart it.
  A curl right after launch caches the same in Windows' own DNS (seen 2026-12-11), so wait
  ~30 s before the first check; `ipconfig /flushdns` needs admin, the cache expires in a minute.
- **"failed to request quick Tunnel ... EOF"**: a passing trycloudflare glitch; retry. The
  failed launch leaves its `vite preview` running (seen 2026-12-10), so the retry moves to the
  next port: stop the orphan by its exact pid (Get-NetTCPConnection on the port).
- **An address that never resolves** (NXDOMAIN even from 1.1.1.1 minutes later): the script
  prints the address before cloudflared connects, and trycloudflare can be rate-limiting
  after several launches in a row (`429 Tunnelstore request failed`, seen 2026-12-16; it
  shows only when cloudflared.exe is run by hand). Run `pnpm tunnel:stop`, wait a couple of
  minutes, launch once.
- **The local port isn't printed**: it is one above the last "Port N is in use" line, or 4173
  when there is none.
- **Stale data shows nothing new**: the page reads `public/data/dashboard.json`. If the change
  is in what the ingest writes, the local file lacks it; fetching ESPN needs the owner's yes,
  so offer `--competitions a,b` for one or two leagues rather than a full ingest.
- **Playwright isn't found from the scratchpad**: when a headless check is really needed (the
  owner usually just looks), run the Node script from the repo root with
  `NODE_PATH=./node_modules node <script>`.
