---
paths:
  - "CLAUDE.md"
  - "docs/**"
  - ".claude/rules/**"
---

# Writing docs

Every line here is read on many future tasks and goes stale when the code moves. Write less.

- **Where things go**: the product spec and project-wide rules in `CLAUDE.md`; open
  questions for the owner in `docs/DECISIONS.md`; probe findings and the provider chosen
  per competition in `docs/sources.md`; one subsystem's rules in
  `.claude/rules/<subsystem>.md`, scoped by `paths:`. Say a thing once, in the file that
  owns it.
- **A rule file is a list of instructions**: an invariant, a contract between files, a
  gotcha, a "don't". Never what the code plainly does, history, or a number's value.
- **Rule file shape**: `paths:` frontmatter, `# Title`, one line of purpose, bullets. A
  `paths:` entry must match a real file; rename it with the code.
- **Settled is deleted**: an answered decision leaves `DECISIONS.md`. Git keeps history.
- **Uncertain football facts** (rights holders, formats, ids) go in `config/` with a
  `# verify` comment, never hardcoded, and the owner is told.
- A change that makes a doc wrong fixes it in the same commit.
