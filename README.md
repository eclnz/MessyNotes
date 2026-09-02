# messynotes

A canvas for work that has structure you didn't plan.

Objects go on a canvas, you say what depends on what and who's involved, and **the layout
is computed** — from time, links, focus and the view you're in. You never position
anything.

- **Automatic layout.** Placement comes from dates, dependencies and focus.
- **Focus-driven density.** Showing everything at once is a failure state.
- **Nothing is ever prevented.** A task whose prerequisites aren't met is *waiting* —
  dimmed and labelled — and still completable. Nothing is blocked or locked.
- **Tasks and events are different things.** A task gets completed; an event just happens.

Six object types, three link types, seven designed views over one graph. Local-first,
offline, no account.

## Status

**Nothing is implemented.** This is a fresh start: the v1.1 interaction model in
[SPEC.md](SPEC.md) and an empty project that builds, runs and tests. The spec is the
source of truth — code follows it, and where the two disagree the spec gets amended
first.

## Running it

```bash
npm install
npm run dev      # http://127.0.0.1:5173
npm test         # vitest
npm run build    # typecheck + production build
npm run check    # biome lint + format
```

## Stack

Vite · React 19 · TypeScript (strict) · Vitest · Biome. No state library, no canvas
library, no layout library yet — those are decisions to make against §5 rather than
inherit.
