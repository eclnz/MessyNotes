# messynotes

A canvas for work that has structure you didn't plan.

Most tools make you file a thought before you've finished having it, then make you
maintain the filing forever. messynotes doesn't. Objects go on a canvas, you say what
depends on what and who's involved, and **the layout is computed** — from time, links,
focus and the view you're in. You never position anything.

Four ideas do most of the work:

- **Automatic layout.** Placement comes from due dates, dependencies and focus. Dragging
  is a linking gesture, not a positioning one.
- **Focus-driven density.** Showing everything at once is a failure state. The canvas
  shows a neighbourhood and expands outward when you ask.
- **Nothing is ever prevented.** A task whose prerequisites aren't met is *waiting* —
  dimmed and labelled — but always completable. Nothing is blocked or locked.
- **Tasks and events are different things.** A task gets completed; an event just
  happens. If it would happen whether or not you did anything, it's an event.

Six object types — Task, Note, Person, Location, Event, Project — three link types, and
seven designed views over one graph. Local-first, offline, no account.

The full interaction model is in [SPEC.md](SPEC.md).

## Prototype

```bash
npm install
npm run dev      # http://127.0.0.1:5173
npm test
```

**The prototype predates this spec** and was built against the earlier design
([docs/spec-v0.7-emergent-structure.md](docs/spec-v0.7-emergent-structure.md)). It
demonstrates the canvas, capture, typed links, filtering and search — but it stores
hand-placed positions and has no dependency states, events, people, locations or
automatic layout. Treat it as a rendering and interaction sandbox, not as an
implementation of SPEC.md.

### The example vault

`fixtures/example-vault/` holds a worked example in the current object model — a young
professional's work projects, hobbies, chores and things coming up. 70 objects across all
six types (34 tasks, 12 notes, 8 events, 6 people, 5 locations, 5 projects) and 45 links,
16 of them dependencies.

It exists to exercise the parts of the spec that only bite with real data: events on both
sides of a dependency (*draft the comms* → **cutover window** → *verify the invoices*),
people linked into more than one cluster, undated tasks inside dated chains, and projects
that nest.

Open `?lab` to see the layout engine run over it.

`fixtures/legacy-vault/` is the pre-v1.1 vault, kept only so the older prototype
still runs.
