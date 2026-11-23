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
  (secondary) drive the calendar's highlight and filter, and must be listed under `teams:`; `derbies` the importance score.
- `tv-overrides.yaml` keys are canonical match ids from `public/data`.
