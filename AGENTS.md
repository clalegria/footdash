# AGENTS.md

How work is split between models and subagents here. Imported by `CLAUDE.md`, which owns
the commands, invariants and conventions; `.claude/rules/` owns subsystem rules.

## The project, for a brief
A single-package TypeScript project: Node ingestion scripts (`scripts/`, run with `tsx`)
fetch football providers into committed JSON snapshots, and a Vite React app (`src/`)
renders them; settings and football facts live in `config/*.yaml`. Subagents load
CLAUDE.md, but a brief restates what binds its task:
- Only provider code (with `src/live/`) touches the network; tests use recorded fixtures.
- The UI reads only the canonical model in `src/model.ts`.
- Never hardcode an uncertain football fact (rights, formats, ids); never change a config
  value, threshold or weight unless the owner asked.
- No commits, pushes, installs, or edits outside the files the brief assigns.

## The main agent (Opus 5.5, high effort)
Owns the outcome: reads intent, makes architectural calls, plans, does hard debugging and
root-cause work, reviews risky changes, settles conflicting findings, integrates subagent
work, runs the final checks and commits. Delegation hands off labour, never ownership.

**Opus plans, Sonnet builds.** The main agent writes no code beyond a tiny edit (a line or
two, a doc tweak): any real implementation, even a small feature, goes to a Sonnet
`implementer` with a tight brief, to save the owner's Opus budget for judgement.

## Who does what
| Task | Model | Effort | Execution |
|---|---|---|---|
| Architecture, plans, complex reasoning | Opus 5.5 | high | Main agent; the built-in Plan agent inherits Opus |
| Hard debugging, major refactor | Opus 5.5 | high | Main agent; `Explore` for fact-finding |
| Provider contracts, team identity, config facts; anything touching keys or Cloudflare | Opus 5.5 | high | Main agent only |
| Well-defined slice of an agreed plan | Sonnet 5.5 | medium; high if subtle | `implementer` |
| Tests and fixtures for written or specified code | Sonnet 5.5 | medium | `test-writer` |
| Focused correctness and convention review | Sonnet 5.5 | medium | `reviewer` |
| Searches, call sites, doc summaries | Haiku 5.5 | medium; low for a plain lookup | `Explore` |
| Bulk mechanical edit across many files | Haiku 5.5 | low | `implementer` with `model: "haiku"` |
| A finished layout or CSS change, once, before the commit; never per tweak, nor for text, logic or data (the main agent never loads the PNGs) | Sonnet 5.5 | medium | `screenshot-checker` |
| Small, explicit edit | — | — | Main agent inline: a spawn costs more than the edit |

An Agent call's `model` and `effort` override the agent's defaults. Never hand
architectural or data-contract work to Haiku to save cost.

## When to delegate
Delegate when the work is self-contained, big enough to repay a cold start (a subagent
re-reads what you already know), and can come back as a summary:
- independent investigations; a plan whose parts own disjoint files (ingest vs UI);
- tests or a review that gain from a fresh pair of eyes.

Keep it inline for a small edit, phases that share a lot of context, two agents on one
file, or when the owner is iterating with you. Use the fewest agents that help.

**Sizing an implementer**: past ~120k context or ~30 calls, split it into 2–3 run in turn
where little carries over (another folder, only exported types), reading each diff before
the next brief. Keep one while steps edit the same files; never one per small step.

## Working economically
Every call re-sends the whole context, so cost grows with calls × context size.
- Read the lines you need (`Read` with offset and limit, `grep -n`), not whole files, and
  never re-read a rule file that already loaded by path.
- Edit with the Edit tool, one call per file; a script is Node, never Python, not even a
  probe (a hook refuses `python -`, which hangs here).
- Line endings are git's and Biome's job (`eol=lf`, `pnpm format`); never convert them.
- Run the checks once, in one call, filtered to their summary lines. While iterating that
  is `pnpm test:changed`; the full `pnpm test` runs once, before the commit.
- Never call a provider when a fixture or `docs/sources.md` already has the answer.

## Briefing a subagent
- **Every brief carries**: the objective; context (files, plan, decisions made); the
  constraints above that apply; scope (files owned, what is out of scope); the
  deliverable; the checks to run.
- **Every agent reports**: what it found or changed, files touched, commands run with
  results, open concerns and questions.
- An agent that finds the task needs more than its scope stops and reports.

## Running in parallel
- Send independent spawns in one message so they run concurrently.
- One owner per file. The main agent settles shared contracts (`src/model.ts`, a zod
  schema, a JSON file's shape, a component's props) before parallel implementation starts.
- Investigation (`Explore`, `reviewer`, Plan) is read-only; edits go to `implementer` or
  `test-writer`.
- Don't reach for `isolation: "worktree"` to dodge a file conflict; split the work.

## Validation and the final report
- The main agent reads every diff a subagent made and re-runs `pnpm typecheck`,
  `pnpm test` (check `Test Files`) and `pnpm lint` on the integrated tree. A subagent's
  "tests pass" is a claim, not evidence.
- Report to the owner: what changed and why, which agents and models did what, the
  checks run and their results, anything unresolved.

## Configuration and fallbacks
- **Enforced by config**: the main model and effort (the owner's user settings: `opus`,
  high for Opus 5.5); each `.claude/agents/*.md` agent's `model` and `effort`; unconfigured
  spawns (`general-purpose`, `claude`) default to Sonnet through `CLAUDE_CODE_SUBAGENT_MODEL`
  in `.claude/settings.json`.
- **Advisory, this file**: whether to delegate, which agent, briefs, parallelism, reports.
- On the Anthropic API `opus`, `sonnet` and `haiku` are Opus 5.5, Sonnet 5.5 and Haiku
  5.5; other providers may map them to older models, and an unsupported effort level falls
  back to the highest one below it. If a model is missing, keep the order (strongest for
  main, middle for implementation and review, lightest for search) and record the
  substitution here. Substitutions in effect: none.
