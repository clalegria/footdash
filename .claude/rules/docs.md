---
paths:
  - "CLAUDE.md"
  - "AGENTS.md"
  - ".claude/agents/**"
  - "docs/**"
  - ".claude/rules/**"
---

# Writing docs
Every line here is read on many future tasks and goes stale when the code moves. Write less.

- **Where things go**: project-wide invariants and commands in `CLAUDE.md`; model choice and
  delegation in `AGENTS.md`, subagents in `.claude/agents/`; one subsystem's rules in
  `.claude/rules/<subsystem>.md`, scoped by `paths:`; what to build next in
  `docs/ROADMAP.md`; open questions in `docs/DECISIONS.md`; an unbuilt design in
  `docs/design/<name>.md`; probe findings and the provider per competition in
  `docs/sources.md`. Say a thing once, in the file that owns it.
- **Limits**, checked by `scripts/docs/docs.test.ts`: CLAUDE.md ≤80 lines, AGENTS.md ≤100,
  a rule file ≤60, ROADMAP ≤120. A DECISIONS entry ≤5 lines; a roadmap item ≤3 lines plus
  a link to its design doc.
- **Replace, don't append.** An edit leaves the file within its limit; to add a line, find
  one to cut.
- **A rule file is a list of instructions.** Each bullet is something not visible in the
  code that Claude would otherwise get wrong: an invariant, a contract between files, a
  gotcha, where something lives, a "don't".
- **Never in a doc**: what the code plainly does, styling and class choices, lists of
  tests, history, chains of cross-references, `§` section numbers. A reason gets half a
  sentence, or a one-line comment beside the code it explains.
- **Rule file shape**: `paths:` frontmatter, `# Title`, one line of purpose, bullets. A
  `paths:` entry must match a real file; rename it with the code.
- **Design doc**: each point DECIDED, PROPOSED (confirm first) or OPEN. As parts are built
  they move to rule files or config; when nothing is left, delete the doc.
- **Uncertain football facts** (rights holders, formats, ids) go in `config/` with a
  `# verify` comment, never in a doc as fact, and the owner is told.
- **Settled is deleted**: a finished roadmap item, an answered decision. Git keeps history.
- A change that makes a doc wrong fixes it in the same commit.
