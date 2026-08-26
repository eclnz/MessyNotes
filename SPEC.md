# MessyNotes — Product & Technical Spec

*Status: draft v0.4 — for refinement, not implementation.*

---

## 1. Thesis

Every mainstream note and task app asks the user to decide, **at the moment of capture**, where a thought belongs: which notebook, which project, which list, which tag. That decision is a tax. It is paid at the worst possible moment — while the thought is still forming — and it is paid hardest by people whose thinking is associative and emergent rather than hierarchical and upfront.

MessyNotes inverts this:

> **Capture is unstructured and spatial. Structure is discovered afterwards, mostly by the system, always confirmable by the user.**

Three commitments follow from that, and everything else in this document is downstream of them:

1. **Zero-decision capture.** Getting a thought out of your head costs one gesture. No field is mandatory. No destination is required. Type is inferred, not asked for.
2. **Clean content, not accumulated content.** A note says one true thing. When it stops being true, it is *edited*. The system never keeps competing versions of the same idea, and never merges or rewrites text on the user's behalf.
3. **Aggressive forgetting of residue — never of intent.** Completed one-off chores and untouched orphan notes leave the view. **An open task never does, no matter how old.** Deferring something for six months is not evidence that it does not matter.

### 1.1 What this is not

- Not a to-do list with a canvas bolted on. The canvas is the primary surface.
- Not a wiki or a second brain. There is no ambition to store everything you read.
- Not a team collaboration tool (v1 is single-user, local-first).
- Not a calendar replacement. It is calendar-*aware*.
- Not a cloud service. Your data stays on your machine.

---

## 2. Core concepts

### 2.1 The Item

The atom of the system. Everything on the canvas is an Item. An item is one thought, one task, one line of a list — never a document containing many.

| Field | Notes |
|---|---|
| `id` | ULID, stable forever |
| `kind` | `note` \| `task` \| `milestone` |
| `text` | Markdown body. Usually one line. |
| `status` | `open` \| `done` \| `parked` \| `dropped` (tasks/milestones only) |
| `due` | optional date/datetime |
| `project` | optional — assigned by the user, never by the system |
| `pinned` | user override that exempts from settling |
| `created` / `modified` / `resolved` | derived from the event log |

**Item kinds — there are three.**

- **Note** — a thought, a fact, a fragment. No completion state, and no truth state. Notes are living text: when a note becomes wrong, the user edits it. See §2.5.
- **Task** — a thing to do. Completes. Settles after completion *only* if it turns out to have been a chore (§2.4).
- **Milestone** — an *outcome*, not an action. Longer horizon. "Onboarding flow ships", not "write onboarding copy". Milestones never settle; they are the skeleton a project hangs on. A milestone's progress is computed from its descendants, never entered manually.

**There is no `question` kind.** A question is a task: *understand this better*. It behaves exactly like any other task — it can be broken into children, it can block a milestone, it completes when you understand the thing. Modelling it separately bought a resolution semantic nobody needs and cost a concept everybody has to learn.

Kind is **inferred at capture from the text** and shown as a small chip the user can flip in one click. "call the dentist" → task. "the API returns 500 on empty body" → note. "why does the retry loop double-fire?" → task (understand it). Inference wrong 20% of the time is fine; asking every time is not.

### 2.2 The Link

Links are typed and directed. An untyped edge says only "these two things are somehow related", which is not enough to compute anything with — no roll-up, no blocking chain, no meaningful traversal. Typing the edges is what turns the graph from a picture into a data structure.

| Type | Meaning | Created by |
|---|---|---|
| `child-of` | Structural containment. The default. | Pressing Tab on a selected item |
| `blocks` | A must finish before B can start | Drag with modifier, or Sweep |
| `relates-to` | Weak association | Manual drag, or accepted suggestion |
| `evidence-for` | A note that justifies a task/milestone | Sweep, or drag onto a milestone |

There is no `supersedes` edge. It existed to model "this note replaced that one", which is exactly the accumulation §1.2 rejects. Duplicates are handled in §2.5.

The user should almost never draw a link by hand. Links come from:

1. **Structural gestures** — Tab makes a child, Enter makes a sibling. Building a list *is* building a tree.
2. **Spatial proximity** — items placed near each other are probably related. Proximity generates *suggested* `relates-to` edges, shown faintly.
3. **The Sweep** — grouping during triage creates real edges.
4. **Clustering** — accepted suggestions materialise as edges.

### 2.3 The Project

A long-lived container of work that keeps producing tasks. Projects have:

- a set of milestones (the outcomes that define "done")
- a live task set
- a **complete, permanent history** of everything ever resolved under it
- a momentum signal (activity over the last N days) used for surfacing
- optionally, **sub-projects**

**Critically: an item's project membership is what protects it from settling.** Project work is history worth keeping. Completed work outside a project is residue.

#### 2.3.1 Nesting and breakout

Projects nest. A piece of work that starts as one task under "API rewrite" can grow into a strand with its own milestones, and forcing that strand to stay a flat list of tasks misrepresents it.

Rules that keep nesting from becoming bureaucracy:

- **Nesting is never required and never requested at capture.** It appears only when the user promotes something, or accepts a breakout suggestion.
- **A sub-project rolls up by default.** The parent's board, timeline and history include descendants unless the user collapses them. You do not have to navigate a tree to see your own work.
- **Depth is soft-capped at three.** Beyond that the app stops offering "make sub-project" and offers **breakout** instead.
- **Breakout** promotes a sub-project to top-level, keeping its full history, milestones and edges. A `spun-out-of` reference to the former parent survives so the lineage is still traversable, and both projects still show the shared history.

Breakout is *suggested*, not automatic, when a sub-project crosses thresholds that mean it has become its own thing:

```
suggest_breakout when
      own_milestones ≥ 2
  AND open_tasks ≥ 12
  AND momentum_30d ≥ parent_momentum_30d × 0.6
  AND cross_edges_to_parent / total_edges < 0.25
```

The last term is the important one: a strand that barely touches its parent any more is already a separate project, whatever the tree says.

### 2.4 The Chore

Not a separate type — a *state a completed task falls into*. At the moment of completion, a task is a chore if it has no project, no children, and nothing links to it. It has served its purpose. It settles out of every default view within days and lives on only in search.

This is the retention model in one sentence: **the graph decides what was worth keeping, not the user** — and it only ever decides about things that are *finished*.

### 2.5 Notes are living text

A note has no status and no history of superseded versions. There is exactly one current text, and correcting it means editing it.

- What survives permanently is **that** a note was edited and when — not what it said. (An `item_edited` event carries the new text so state can be rebuilt; compaction, §9.4, drops superseded wordings, which is where this promise is actually enforced.) Time travel (§8) reconstructs the *shape* of the graph on a past date, not the wording of a note on that date.
- **Duplicate detection suggests; it never merges.** When two items look like the same thought, the app surfaces them side by side and offers *keep this one* / *keep that one* / *open both to edit*. Text is never concatenated, summarised or rewritten by the system.
- The same applies to clustering (§6) and to the Sweep: they move items between *groups*, never between *texts*.

---

## 3. Retention & decay

The most opinionated part of the design, and the part most likely to lose user trust if it is wrong.

### 3.1 The line

> **Settling only ever applies to finished work and to untouched orphan notes. An open task is never settled, hidden, dimmed, or expired by the system — at any age.**

This is not a detail; it is a core requirement of the audience. Neurodiverse users routinely defer important tasks for long stretches, and an app that quietly retires anything untouched for 90 days would delete precisely the things that matter most and hurt most to lose. Age is not evidence. The only thing that removes an open task from view is the user saying so.

### 3.2 Rules

**R1 — Nothing is ever deleted by the system.** Settling affects *visibility*. Deletion is manual, explicit and per-item.

**R2 — Four tiers.**

| Tier | Set by | Meaning |
|---|---|---|
| **Active** | — | Appears in canvas, project and Now views. |
| **Parked** | **user only** | "Not now." Leaves Active views, sits in a Parked list, optionally resurfaces on a date the user picks. The honest place for a task you are not going to do this month but are not willing to drop. |
| **Settled** | system | Hidden from default views. Reachable by search, archive, links and time travel. The record is untouched. |
| **Deleted** | **user only** | Tombstoned 30 days, then removed. |

**R3 — What settles, and when.**

| Situation | Settles |
|---|---|
| **Any open task, any age** | **Never** |
| Task done, no project, no children, nothing links to it (a chore) | 3 days after completion |
| Task done, belongs to a project (at any nesting depth) | Never — it is project history |
| Note never edited, never linked, never revisited, not in a project | 30 days after creation |
| Note linked to anything active | Never |
| Anything pinned, and every milestone | Never |
| Item explicitly archived during Sweep | Immediately |
| Item parked by the user | Immediately, into Parked (not Settled) |

**R4 — Settling is visible and reversible.** A weekly digest names what settled. One click restores. The first time an item settles, the app explains itself.

**R5 — Decay does not require the Sweep.** If the user never triages a single day, the system still keeps itself clean on its own (§5.1).

### 3.3 Procrastination is not evidence of unimportance

An old, repeatedly deferred task is usually *aversive*, not unimportant — too big, too vague, or missing a first step. The correct response is help, not demotion.

After a task has been deferred five times, the app asks **once**, and never nags again:

| Answer | What happens |
|---|---|
| **It matters, it's just hard** | Offer to break it down; the app proposes 2–3 candidate first steps from the text, and the smallest one can go straight into Now. The parent stays open. |
| **It matters, not now** | → Parked, with an optional resurface date. |
| **It doesn't matter** | → Dropped. |
| **Leave it alone** | Silence on this item for 90 days. Also a first-class answer. |

Deferral count is *never* used to hide, dim, or auto-drop a task, and it feeds urgency ranking only weakly (§7).

### 3.4 Weight

A derived score, recomputed cheaply, driving ordering and dimming as well as settling eligibility:

```
weight = base(kind)
       + 0.5 · inbound_links
       + 0.3 · outbound_links
       + 1.0 · (project ? 1 : 0)
       + 0.8 · revisits_last_30d
       + 2.0 · (pinned ? 1 : 0)
       − 0.02 · days_since_touch²   (capped; applies to completed items and orphan notes only)
```

Weight is a *display and lifecycle* signal. It is deliberately **not** priority — see §7.

---

## 4. The Canvas

One continuous, infinite, pannable, zoomable plane. **There is not a canvas per day.** There is a single spatial substrate, and *day is a filter over it* — which collapses what were two code paths (today's live canvas, and the read-only archive of past canvases) into one.

### 4.1 Capture

- **Click anywhere and type.** That is the whole capture flow. An item exists the moment a character is typed; there is no save, no confirm, no destination picker.
- **Enter** commits and creates a sibling below, aligned. Typing a list is typing a list — but every line is its own entity in the graph.
- **Tab** on a selected item creates a **child**, indented and edge-connected. This is the primary structuring gesture and it should feel exactly like outlining, because outlining is a motion people already have in their fingers.
- **Shift+Tab** promotes.
- **Escape** deselects; the item stays where it is.
- A global capture hotkey drops an item onto the canvas from anywhere in the OS.

### 4.2 Lenses (filtering)

A **lens** is a saved filter, and it is the primary navigation device. Applying a lens does not move anything — it dims or hides non-matching items and **fits the viewport to what matched**, which is what keeps an infinite plane navigable.

Filterable dimensions, all of them backed by the event log (§9.3):

| Dimension | Examples |
|---|---|
| Created | today, this week, a date range |
| Modified | touched today, untouched for 30 days |
| Completed | resolved this week, resolved under project X |
| Due | overdue, due this week, no due date |
| Due changed | pushed more than twice |
| Kind / status | open tasks, milestones, parked |
| Project | one project, with or without sub-projects |
| Graph | blocking something, orphaned, in a suggested cluster |

Lenses compose (`open AND overdue AND project:api`), are saveable and nameable, and are keyboard-switchable. **Today** and **Now** are just built-in lenses, not special screens.

**The default lens** is deliberately generous, since the point is that nothing gets stranded:

```
created:today OR modified:today OR due:<=today
OR (kind:task AND status:open AND touched_within:7d)
OR pinned:true
```

### 4.3 Spatial semantics

Position is meaningful but never binding:

- Proximity implies relation → faint suggested edges, one click to accept.
- Vertical stacking with alignment reads as a list.
- Dragging one item onto another offers: *make child* / *link*. (Not *merge* — see §2.5.)
- Lasso selection groups; grouping a selection creates a **cluster** — a soft, unnamed overlay that can later become a project.

Layout is never rearranged by the system without an explicit user action ("tidy", "auto-arrange"). The mess is the user's; the app does not clean it up behind their back.

### 4.4 Keeping an infinite plane navigable

A continuous canvas needs a spatial strategy or it becomes an unreadable wall. Proposed:

- **Soft day columns.** The plane carries a weak left-to-right time axis. Each day opens a fresh column at the right edge, and new capture lands in today's column by default. Nothing is ever *moved* into a column — this is only where things are first placed.
- Items can be dragged anywhere, including into a project's region of the plane; the day axis is a default, not a constraint.
- **Fit-to-lens** on every filter change, so applying a lens is also a navigation.
- Jump-to-date, jump-to-today, jump-to-project as first-class navigation.
- Zoom-dependent detail: at low zoom, items collapse to weighted dots and edges dominate — the plane reads as a graph.

---

## 5. The Sweep (end-of-day)

An optional, resumable, keyboard-driven triage pass over the day's items. Target: **under 90 seconds for a normal day.**

One item (or one suggested cluster) at a time, with actions on single keys:

| Key | Action |
|---|---|
| `1–9` | Assign to a suggested project |
| `N` | New project from this cluster |
| `A` | Archive (settle now) |
| `D` | Mark done |
| `K` | Park |
| `→` | Leave it, decide later |
| `M` | Promote to milestone |
| `P` | Pin |
| `space` | Skip |

The Sweep leads with **clusters, not items** — it proposes "these six things look like one thing", and accepting assigns all six at once. Most of a day should be dispatched in a handful of keystrokes.

### 5.1 The Sweep must be optional

A daily ritual is a commitment, and this app's target user is precisely the person for whom daily rituals fail. **Design constraint: the app must remain usable and uncluttered for someone who never once opens the Sweep.** Settling (§3), the default lens (§4.2), and clustering (§6) all run regardless. The Sweep makes the system better; it is never load-bearing.

Corollary: there is no streak, no nag, no guilt UI. If the Sweep is skipped for a week, opening it offers "just today" as the default and "the whole backlog" as a deliberate choice.

---

## 6. Clustering & inference

Clustering exists to remove the assignment burden, not to be clever.

**Signals** (blended, cheap ones first):

1. **Spatial proximity on the canvas** — the strongest and most under-used signal. The user has already told you what goes together by where they put it.
2. **Temporal proximity** — items created in the same burst are usually one train of thought.
3. **Lexical overlap** — shared entities, project nouns, repeated phrases.
4. **Existing edges** — connected components are already clusters.
5. **Semantic similarity** — local sentence embeddings, cosine similarity, agglomerative clustering with a conservative threshold.

**Rules:**

- **A cluster is an overlay, not a container.** It has no ownership. Clustering has **no write access to `project`, `status`, `text`, or position** — those fields change only when a human acts. A cluster the user ignores forever is inert.
- **Suggest-only.** Clustering never moves, merges, reassigns or archives anything on its own. Ever. One wrong autonomous move destroys trust in the whole system.
- Assignment happens when the user accepts a suggestion in the Sweep or on the canvas. The cluster is what makes that one keystroke instead of six.
- Suggestions are shown as a soft halo on the canvas and as grouped cards in the Sweep.
- Accept is one gesture; reject is one gesture and is **remembered** (a rejected pairing is down-weighted for that project).
- Suggested project assignment is confidence-gated: below threshold, propose "new group?" rather than guessing a wrong home.
- **Runs locally by default.** Embeddings on-device. Any cloud model is opt-in, per-vault, and off by default — these are the user's private, unfiltered thoughts, and that is the most sensitive data a person keeps.

---

## 7. Priority

Priority is where task apps go to die. People will not maintain a P1/P2/P3 field, and if they do, everything becomes P1.

**The design:**

- **No global priority field.** Instead, a **Now list** with a hard cap of 5 items. Ranking 5 things is easy; ranking 200 is impossible, which is why nobody does it.
- **Computed urgency** orders everything else and proposes candidates for the Now list:

```
urgency = due_pressure(due, now)        // rises steeply near/after due
        + 0.6 · blocking_count           // things waiting on this
        + 0.4 · project_momentum         // active projects pull ahead
        + 0.3 · milestone_proximity      // nearest milestone's closeness
        − 0.1 · deferral_count           // weak, capped, never hides anything
```

- The deferral term is deliberately **weak and capped**. It nudges ranking; it does not decide importance. What deferral actually triggers is the one-time conversation in §3.3, whose default outcome is *help breaking it down*, not demotion.
- Dragging to reorder the Now list is a training signal, not just a sort.
- Due dates are optional and never invented by the system.

---

## 8. The graph, used properly

A graph view that draws untyped edges is a poster — pretty, and unable to answer a question. Because edges here are typed and directed (§2.2), the graph can answer questions and drive views:

- **Blocking chains** — "what is actually stopping milestone X?" is a graph traversal, rendered as a path.
- **Milestone roll-up** — completion computed from descendants; a milestone can never be "done" with open blocking children.
- **Project roll-up** — the same traversal across sub-projects (§2.3.1), and the input to breakout suggestions.
- **Orphan detection** — notes attached to nothing are settling candidates and cluster candidates.
- **Time travel** — a scrubber replays the graph's *structure* on any past date from the event log. Note wording is not versioned (§2.5).
- **Project extraction** — select a subgraph → promote to project or sub-project, edges intact.
- **Query views** — saved graph queries are just lenses (§4.2).
- **Local graph in the inspector** — every item shows its immediate neighbourhood, one hop, always.

---

## 9. Storage

**Constraint added in v0.4: the schema must not be a commitment.** Fixing a relational schema before the model has settled means a migration on every branch, dev databases that do not match the code, and a class of bug that has nothing to do with the product. Early-stage schema churn is a tax on exactly the phase that should be cheapest.

So the storage layer is arranged so that **there is nothing to migrate**.

### 9.1 The log is the store

The app already needs an append-only event log — it is the source of truth for time (§4.2, §8, §10). In v0 it is the source of truth for *everything*, and the only thing persisted.

```
vault/
  log.ndjson           # append-only — this is the vault
  snapshots/           # projection dumps; disposable
  attachments/
```

Every state change is an event appended to the log. Current state — items, edges, projects, clusters — is a **projection**: an in-memory structure rebuilt by replaying the log.

What that buys:

| Problem | Why it disappears |
|---|---|
| Migrations on every schema change | There is no schema. There is an event vocabulary, and it grows additively. |
| Reshaping state | A code change to the projection, not a data migration. Change it and restart; the log is untouched. |
| Branch switching breaking the dev vault | Two builds with different projections read the same log. |
| Unreadable fixtures | A test vault is a few dozen lines of NDJSON, diffable in review and editable by hand. |
| Lock-in | The vault is already plain text. No export machinery needed to make that true. |

Time travel (§8), undo, and the timeline (§10) also stop being three features and become one mechanism — and they were required anyway, which is what makes the marginal cost of this approach small.

### 9.2 Events

```json
{"seq":412,"t":"2026-08-25T09:14:02Z","op":"item_created","id":"01J7X8N5K9","kind":"task","text":"Call the dentist"}
{"seq":413,"t":"2026-08-25T09:14:40Z","op":"edge_added","src":"01J7X8N5K9","dst":"01J7X8M2A1","type":"child-of","source":"gesture"}
{"seq":414,"t":"2026-08-29T11:02:10Z","op":"due_changed","id":"01J7X8N5K9","from":"2026-08-27","to":"2026-08-29"}
```

The event vocabulary is the **only** compatibility surface in the system, so it gets the discipline a schema would otherwise have consumed:

- Events are **immutable**. History is never rewritten.
- Fields are **added, never repurposed**. An `op` name means one thing forever; a changed meaning is a new op.
- **Unknown ops are preserved, never dropped.** An older build must not silently rewrite a log it does not fully understand — the vault header carries a `format_version`, and a build that finds a newer one opens read-only and says so.
- A renamed op gets a **read-time upcaster**. The log stays as written.
- **Compaction (§9.4) is the only operation that removes anything**, and it is explicit.

### 9.3 Snapshots and startup

Replaying a year of events on every launch is not acceptable, so the projection is snapshotted periodically. Startup loads the newest snapshot and replays the tail.

Snapshots are **disposable and stamped with the projection version**. A snapshot written by a different build is discarded and rebuilt, never trusted — which is precisely what makes switching branches safe. Rebuild-from-scratch is always available, is a first-class command in the app rather than a recovery script, and is tested in CI.

### 9.4 Compaction

One honest consequence of the design: because `item_edited` must carry the new text for the projection to rebuild, an uncompacted log accumulates **every past wording of every note** — exactly the accumulation §2.5 rejects.

Compaction resolves it, and runs periodically and on demand:

- Superseded text payloads are dropped. **The edit event survives with its timestamp and no payload** — so the *fact* of the edit remains, the wording does not. This is §2.5 enforced at the storage layer rather than merely promised at the UI.
- Events for deleted items past their 30-day tombstone are removed.
- Everything the timeline, the calendar and time travel read is preserved by construction.

Compaction snapshots first, and it is the reason "the log is the store" does not mean "the log grows forever".

### 9.5 When SQLite arrives

Not in v0. It arrives when the projection outgrows memory or the queries outgrow array scans — realistically, full-text search past ~20k items, or graph traversals that need real indexes.

When it does, it arrives as a **derived index built from the log: disposable, rebuildable, never authoritative.** Which means the migration problem never comes back. A schema change to a derived index is a delete-and-rebuild, not a migration, and it can happen on a branch without touching anyone's data. If the index and the log ever disagree, the log wins.

## 10. Screens

1. **Canvas** — the default and the primary surface, with the lens bar. "Today" is a lens, not a screen. §4.
2. **Sweep** — end-of-day triage. §5.
3. **Projects** — tree, sorted by momentum, with milestone progress bars and roll-up toggles.
4. **Project detail** — four tabs over one dataset, all of which include sub-projects by default:
   - *Board* — open work by milestone
   - *Graph* — the project's subgraph, typed edges, blocking paths
   - *Timeline* — created / edited / due / due-changed / resolved along a time axis; due-date churn is drawn explicitly, because repeated slippage is the signal that a plan is wrong
   - *History* — everything ever resolved here, permanent, searchable
5. **Now** — the capped 5, plus ranked candidates. §7.
6. **Parked** — the user's own "not now" list, with resurface dates. Never mixed into the archive.
7. **Calendar** — month/week over the event log; not a scheduler, a record.
8. **Archive & Search** — full-text over everything including settled items; the promise that makes settling safe.
9. **Inspector** — a panel, not a page: item detail, local graph, full event history.

---

## 11. Scope

**v0 — Capture (nothing else matters if this is wrong)**
Continuous canvas, items (three kinds), Tab/Enter structuring, kind inference, the append-only log vault with in-memory projections and snapshots, basic lenses, search.

**v0.5 — Structure**
Projects and sub-projects, milestones, the Sweep, typed links, settling and Parked, archive.

**v1 — Sense-making**
Project screen with all four tabs, event log surfaced as timeline and calendar, the full lens system, Now list and computed urgency, breakout suggestions.

**v1.5 — Assistance**
Local embeddings, clustering suggestions, proximity-suggested links, duplicate detection, the §3.3 deferral conversation, learning from rejections.

**v2 — Reach**
Mobile quick-capture, vault sync, time-travel scrubber, plugin/API surface.

---

## 12. Architecture

Written for iteration speed. The parts most likely to change should be the cheapest to change.

### 12.1 Layers

```
UI (React) ──→ selectors ──→ projection (in memory)
                                  ↑
commands ──→ domain core (pure) ──→ events ──→ log (append-only)
```

- **The domain core is pure.** Weight, urgency, settling eligibility, kind inference, breakout thresholds, cluster scoring, the deferral conversation — every interesting rule in this document is a pure function over plain data. No I/O, no storage, no clock. It is testable with no fixtures and no database, which is where most of the development speed comes from.
- **Time is an input.** `now` is passed in, never read inside the core. Otherwise decay (§3) and urgency (§7) can only be tested by waiting.
- **Every mutation is a command** → validated by the core → emits events → appended to the log → applied to the projection. One code path for all writes. Undo is the inverse event, time travel is a replay to sequence *N*, and the timeline is the log rendered.
- **The UI never touches storage.** It reads selectors over the projection.

### 12.2 Ports

Storage is a port with two adapters from day one: **in-memory** (tests, and the fastest dev loop) and **log-backed** (the app). SQLite later is a third adapter, not a rewrite. Embeddings are a port too — a stub returning fixed vectors keeps clustering testable offline and in CI.

### 12.3 Stack

- **Shell:** Tauri (Rust) or Electron. Local-first, filesystem access, global hotkey. Desktop before mobile.
- **UI:** TypeScript + React; canvas on a virtualised scene graph. Evaluate `tldraw` and `React Flow` against a bespoke renderer, benchmarked at ~20k items with ~5k visible and typed edges.
- **Search:** an in-memory inverted index in v0; SQLite FTS5 when §9.5 triggers.
- **ML:** ONNX Runtime, on-device, behind the embeddings port.

### 12.4 Rules that protect the loop

- **v0 ships with no migrations at all.** If a change needs a migration, it belongs to a derived index, not to the log.
- Fixture vaults are committed NDJSON — small, readable in a diff, hand-editable.
- `--vault <path>` and `--fresh` flags. Never one implicit dev database.
- CI: pure-core unit tests; **projection determinism** (same log → same projection); rebuild-from-scratch equivalence; and a compaction test asserting the timeline is unchanged and no superseded text survives.

## 13. Risks

| Risk | Mitigation |
|---|---|
| The Sweep is a daily ritual, and rituals fail for exactly this user | §5.1 — the app must work fully without it |
| Settling hides something that mattered | Open tasks never settle (§3.1); never delete; weekly digest; one-click restore |
| Clustering guesses wrong and erodes trust | Overlay only, no write access, remembers rejections, confidence-gated |
| A continuous canvas becomes an unnavigable wall | §4.4 — soft day columns, fit-to-lens, zoom-dependent detail, generous default lens |
| Sub-projects reproduce the bureaucracy of project trackers | Never required, roll up by default, depth soft-capped at 3, breakout instead of depth |
| Event sourcing is more upfront machinery than writing state to disk | The log is required regardless (§8, §10); the marginal cost is the projection |
| An uncompacted log retains every past wording of every note | Compaction (§9.4) drops superseded text and keeps the fact of the edit |
| Replaying a long log makes startup slow | Snapshots plus tail replay; full rebuild tested in CI but off the hot path |
| Scope. All of §10 is a large app. | v0 is *only* capture, and v0 must be independently pleasant to use |

---

## 14. Open questions

1. **Is "soft day columns" the right spatial strategy** for a continuous plane, or should the canvas be spatially free with lenses doing all the navigation work? (§4.4)
2. **Are the breakout thresholds right,** and should breakout ever be automatic for a strand with almost no edges back to its parent? (§2.3.1)
3. **How does a parked item resurface** — a date the user sets, a nudge when its project regains momentum, or only when they go looking?
4. **Sync conflict semantics (v2).** A log-backed store makes operation-level sync the obvious mechanism — merge two logs by sequence and replay. The open part is conflict semantics: two devices editing one note's text is the only genuinely ambiguous case, and last-writer-wins loses words. Is a CRDT for item text worth it, or is "here are both, you pick" honest enough?
5. **Should note edits be versioned at all?** §2.5 says no, which is clean, but it means an accidental overwrite is unrecoverable without OS-level backups. A short local undo history is a possible middle ground.
6. **Retention defaults** — are 3 days (chores) and 30 days (orphan notes) right, or should they adapt to how much the user actually captures?
7. **Multi-project membership** — still one project plus `relates-to` edges, or does nesting change the answer?
8. **Compaction and snapshot cadence** — how often, and how much log tail is worth keeping uncompacted for the sake of a longer undo history?

---

## Appendix — decisions log

| # | Question | Resolution (v0.2) |
|---|---|---|
| 1 | Is `question` a real kind? | **No.** A question is a task: *understand this better*. Kind list is note / task / milestone. |
| 2 | Do notes carry a truth state? | **No.** Notes are edited in place. `supersedes` removed; the system never merges or rewrites text. |
| 3 | Should projects nest? | **Yes**, with roll-up by default, depth soft-capped at 3, and breakout to top-level when a strand outgrows its parent. |
| 4 | Per-day canvas or continuous? | **Continuous**, with day as one filter among many. One canvas code path; lenses do the rest. |
| 5 | What can clustering change? | **Nothing.** Clusters are overlays with no write access to project, status, text or position. |
| 6 | Can an unfinished task be retired? | **Never by the system.** Only Parked or Dropped by the user. Procrastination is not evidence of unimportance. |
| 7 | How far do we bend for Obsidian? | **Dropped entirely (v0.3).** Interop was constraining the model and the storage layer for a benefit not being claimed. The vault is a single SQLite database; portability comes from a complete, re-importable export and durability from rolling snapshots. |
| 8 | Commit to a SQLite schema now? | **No (v0.4).** A relational schema is a commitment the model has not earned yet. The vault is an append-only event log with in-memory projections; SQLite returns later as a derived, rebuildable index — at which point a schema change is a rebuild, not a migration. |
