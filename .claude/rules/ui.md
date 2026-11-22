---
paths:
  - "src/**/*.ts"
  - "src/**/*.tsx"
---

# Web app
The Vite React app that reads `public/data/*.json`. Page design: `docs/design/product.md`.

- **Read only the canonical model** (`src/model.ts`), never a provider's shape.
- **Times**: convert UTC to `Atlantic/Madeira` only through `src/lib/time.ts`; 24h clock,
  Portuguese-style dates (`sáb 21 nov`). Labels are English.
- **Mobile-first, dark by default.** Check a layout at phone width before desktop.
- **Never fetch a provider from the browser**: no keys, no third-party APIs at runtime.
- A "likely" PT channel (rights map) renders differently from a confirmed one.
- Show staleness: a provider marked `stale` gets a "data from X h ago" badge.
- Charts stay minimal: load the `dataviz` skill before writing one.
- Routes are TanStack Router file routes in `src/routes/`; `routeTree.gen.ts` is generated,
  never edited.
