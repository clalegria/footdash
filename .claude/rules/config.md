---
paths:
  - "config/*.yaml"
---

# Config files
The owner's settings and football facts, edited by hand (often from a phone).

- **Anything uncertain gets `# verify`** (rights holders, provider ids, formats) and the
  owner is told; never present a guess as fact.
- **Keep comments plain and short**: the owner edits these in GitHub's web editor.
- **Never rename a key without updating its zod schema** in `scripts/lib/config.ts` and
  its test in the same change.
- `teams.yaml` ids are canonical slugs; `favourites` (main interest) and `follow`
  (secondary) drive the calendar's highlight and filter, and must be listed under `teams:`; `derbies` is read but unused (the importance score was dropped).
  `countries` gives a club's flag in UEFA tables only where no ingested domestic league
  does; the ingest logs UEFA clubs still missing one. `name_fixes` (slug → `short`/`name`) replaces
  ESPN's club names in both languages; `names_pt` (slug → name) is the club's name in PT.
- `national_favourites` / `national_follow` are national team slugs (ESPN's English name),
  not listed under `teams:`; the ingest merges them into the snapshot's favourites/follow.
  `national-teams.yaml` maps ESPN's FIFA code to the flag code, which also gives the PT name.
- `tv-overrides.yaml` and `highlight-overrides.yaml` keys are canonical match ids from
  `public/data`.
- `broadcasters-*.yaml` keys are competition ids from `competitions.yaml`; every channel is
  `# verify` and rechecked each season (rights move). Other countries: only UK, ES, US.
