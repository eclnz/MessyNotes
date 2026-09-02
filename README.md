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
offline, no account. The interaction model is [SPEC.md](SPEC.md).

## Running it

```bash
npm install
npm run dev      # http://127.0.0.1:5173
npm test         # layout engine acceptance suite
npm run bench    # layout timings across 28–900 nodes
```

Click a card to focus it, <kbd>Shift</kbd>+<kbd>→</kbd> to bring in the next hop,
<kbd>Space</kbd> to complete, <kbd>1</kbd>–<kbd>7</kbd> for views, <kbd>⌘Z</kbd> to undo.
Changes persist locally; **reset** restores the example vault.

## What is built

| | |
|---|---|
| §2 Object model | Six types, links stored separately from objects |
| §4.5 Dependency state | waiting / clear, computed from the graph, never stored |
| §5.1 Layout | Time+Spring, Time grid, Spring; granularity adapts to the span |
| §5.2 Clustering | Dependency chains only; a shared person never merges two |
| §5.3 Mirrors | People, locations and reference notes appear once per cluster |
| §5.5 Projects | Visible regions, nested, measured around their members |
| §5.6 Force model | X pinned by date, only Y solved; four acceptance criteria, tested |
| §6 Focus | Click to focus, expand outward a hop at a time; filters win over focus |
| §7 Views | The seven, each with its own layout mode and arrow policy |
| §8 Archive | Auto-archive after the global delay; an archived prerequisite counts as met |
| §12 Undo | One timeline, snapshots, restores the view and focus it happened in |
| §16 Notifications | Date pills and overdue badges on the view switcher |
| §19.2 Position | Due, then scheduled, then inferred from the chain, then "No date" |
| §19.5 Overdue | Its own column, order-preserving |
| §20 Events | First-class, on both sides of a dependency, "didn't happen" |

## What is not built yet

The Inbox (§3.2), Link and Dependency mode (§4.1–4.3), subtasks (§10), templates (§14),
calendar import (§15), List mode (§17), recurrence projection (§19.4), event spans across
columns (§20.2), cluster collapse into summary cards (§5.2), and animation (§5.4).

Linking commands exist and are cycle-checked; there is no UI for them yet.

## The example vault

`fixtures/example-vault/` — 70 objects across all six types and 45 links, exercising
events on both sides of a dependency, people linked into more than one cluster, undated
tasks inside dated chains, and nested projects.
