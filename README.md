# MessyNotes

A note-taking and work app for people who think as they go.

Most tools make you decide where a thought belongs *before* you've finished having it — which notebook, which project, which list. MessyNotes doesn't. You drop thoughts onto a canvas. Structure is discovered afterwards, mostly by the app, always confirmable by you.

Three commitments:

- **Zero-decision capture.** Click, type, done. No fields, no destination, no filing.
- **Clean content.** A note says one true thing. When it stops being true you edit it — the app never keeps competing versions or rewrites your words.
- **Forget the residue, never the intent.** Finished one-off chores disappear from view. An open task never does, however long it has sat there.

Underneath is a typed, directed graph and a full history of when things changed, so the app can answer real questions: what is blocking this outcome, what did this project look like in June, which deadlines have quietly moved three times. A vault is a small folder of plain-text records on your machine — one line per thought, grouped by month, no database, no schema, no cloud.

## Running the prototype

```bash
npm install
npm run dev      # http://127.0.0.1:5173
npm test         # core invariants, record round-trip, kind inference
```

It opens on a seeded example vault — a young professional's work projects, hobbies,
chores and things coming up. 53 records across three month files, in
`fixtures/example-vault/`.

Click anywhere and type. <kbd>Enter</kbd> makes a sibling, <kbd>Tab</kbd> makes a child,
<kbd>Space</kbd> completes a task, drag moves an item or pans the plane, ⌘/Ctrl+wheel
zooms. Below 42% the cards collapse to weighted dots and the plane reads as a graph.

The lens bar filters without moving anything and fits the viewport to what matched.
Worth trying: **Slipping** (due dates pushed more than once), **Archive** (what the
system has quietly settled), **Parked** (what you set aside yourself).

What runs today is the v0 slice of the spec: capture, the continuous canvas, typed
edges, lenses, search, and the settling rules. The Sweep, clustering and the project
screens are not built yet. The prototype runs in the browser against an in-memory
adapter; the filesystem adapter that writes month-grouped records is implemented and
tested, but the desktop shell is not wired up.

**Status: pre-implementation on everything past v0.** The design is in [SPEC.md](SPEC.md).
