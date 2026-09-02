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

Click a card to focus it, <kbd>Shift</kbd>-click to add to the selection,
<kbd>Shift</kbd>+<kbd>→</kbd> to bring in the next hop, <kbd>Space</kbd> to complete,
<kbd>L</kbd> to link and <kbd>D</kbd> to make the selection depend on what you pick next,
<kbd>1</kbd>–<kbd>7</kbd> for views, <kbd>⌘Z</kbd> to undo. The Inbox on the left captures
without deciding anything: <kbd>Enter</kbd> for a task, <kbd>⇧Enter</kbd> for a note.
Changes persist locally; **reset** restores the example vault.

## What is built

| | |
|---|---|
| §2 Object model | Six types, links stored separately from objects |
| §4.5 Dependency state | waiting / clear, computed from the graph, never stored |
| §5.1 Placement | Constructed, not settled: chains left-to-right, satellites attached, projects packed as blocks |
| §5.2 Clustering | Dependency chains only; a shared person never merges two |
| §5.3 Mirrors | People, locations and reference notes appear once per cluster |
| §5.5 Projects | Visible regions, nested, measured around their members |
| §5.6 Guarantees | No overlaps by construction, flow held, deterministic; all tested |
| §6 Focus | Click to focus, expand outward a hop at a time; filters win over focus |
| §7 Views | The seven, each with its own layout mode and arrow policy |
| §8 Archive | Auto-archive after the global delay; an archived prerequisite counts as met |
| §12 Undo | One timeline, snapshots, restores the view and focus it happened in |
| §16 Notifications | Date pills and overdue badges on the view switcher |
| §19.2 Dates | What a card says and how it is treated, never where it sits |
| §19.5 Overdue | A state a card wears, with a red pill and a count on the switcher |
| §3.2 Inbox | Quick capture, two-way; un-placing keeps links and dates |
| §4.1–4.2 Link mode | Select, choose targets, commit the batch as one undo entry; cycles refused |
| §20 Events | First-class, on both sides of a dependency, "didn't happen" |

## What is not built yet

Drag-to-link (§4.3), subtasks (§10), templates (§14), calendar import (§15), List mode
(§17), recurrence projection (§19.4), cluster collapse into summary cards (§5.2), and
animation (§5.4).

## The example vault

`fixtures/example-vault/` — 70 objects across all six types and 45 links, exercising
events on both sides of a dependency, people linked into more than one cluster, undated
tasks inside dated chains, and nested projects.
