---
paths:
  - "scripts/screenshots/**"
---

# Screenshots

`pnpm screenshots` renders the dashboard to PNGs in `scripts/screenshots/out/` (emptied
each run) for Claude to Read. How it works is in the headers of `main.ts`, `server.ts`
and `steps.ts`.

- **It is how Claude sees the UI**: never the owner's own browser, and no browser MCP
  without asking first.
- **Capture only what a change touched**, one variant unless the change is about width.
  Phone (390x844) and desktop (1440x900) by default; `--laptop`, `--wide` and `--light`
  only when asked. An unknown step name lists them all.
- **Keep the privacy rules in `main.ts`**: Playwright's bundled Chromium only (never a
  `channel`), a throwaway context per variant, and every non-localhost request aborted.
- **Never point it at a dev server already running**: `server.ts` starts this checkout's
  own on a free port; `pnpm dev` and `pnpm tunnel` may be running.
- **The clock is the snapshot's**: the page's `Date` is fixed at `generatedUtc` of
  `public/data/dashboard.json`, so the calendar shows that week, not today.
- **A step is reached from the one before it**, by role and visible text (the PT labels),
  never a CSS class: the styling is what the pictures check. An optional step is skipped
  with a reason; a required one fails naming the step and what it looked for.
- A page error, a console error or Vite's error overlay fails the run.
- **Reading the pictures**: Read shrinks a tall PNG, so a long page loses fine detail.
