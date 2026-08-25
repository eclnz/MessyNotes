# MessyNotes — Product & Technical Spec

*Status: draft v0.1 — for refinement, not implementation.*

---

## 1. Thesis

Every mainstream note and task app asks the user to decide, **at the moment of capture**, where a thought belongs: which notebook, which project, which list, which tag. That decision is a tax. It is paid at the worst possible moment — while the thought is still forming — and it is paid hardest by people whose thinking is associative and emergent rather than hierarchical and upfront.

MessyNotes inverts this:

> **Capture is unstructured and spatial. Structure is discovered afterwards, mostly by the system, always confirmable by the user.**

Two commitments follow from that, and everything else in this document is downstream of them:

1. **Zero-decision capture.** Getting a thought out of your head costs one gesture. No field is mandatory. No destination is required. Type is inferred, not asked for.
2. **Aggressive forgetting.** A system that never forgets becomes a landfill, and a landfill is as paralysing as a blank page. MessyNotes actively removes low-value residue from view — but **never deletes it**, and always makes it retrievable.

### 1.1 What this is not

- Not a to-do list with a canvas bolted on. The canvas is the primary surface.
- Not a wiki or a second brain. There is no ambition to store everything you read.
- Not a team collaboration tool (v1 is single-user, local-first).
- Not a calendar replacement. It is calendar-*aware*.
- Not a cloud service. Your notes are files on your disk.

---

## 2. Core concepts

### 2.1 The Item

The atom of the system. Everything on a canvas is an Item. An item is one thought, one task, one line of a list — never a document containing many.

| Field | Notes |
|---|---|
| `id` | ULID, stable forever |
| `kind` | `note` \| `task` \| `milestone` \| `question` |
| `text` | Markdown body. Usually one line. |
| `status` | `open` \| `done` \| `dropped` (tasks/milestones only) |
| `due` | optional date/datetime |
| `project` | optional — assigned during Sweep or inferred |
| `pinned` | user override that exempts from decay |
| `created` / `modified` / `resolved` | timestamps (derived from the event log) |

**Item kinds:**

- **Note** — a thought, a fact, a fragment. No completion state. It is context.
- **Task** — a thing to do. Completes. Decays after completion unless it belongs to a project.
- **Milestone** — an *outcome*, not an action. Longer horizon. "Onboarding flow ships", not "write onboarding copy". Milestones do not decay; they are the skeleton a project hangs on. A milestone's progress is computed from its descendants, never entered manually.
- **Question** — an open loop. Behaves like a task but resolves by being *answered* rather than done, and answering it creates a linked note. (Optional for v1 — see §11.)

Kind is **inferred at capture from the text** and shown as a small chip the user can flip in one click. "call the dentist" → task. "the API returns 500 on empty body" → note. "should we drop the free tier?" → question. Inference wrong 20% of the time is fine; asking every time is not.

### 2.2 The Link

Links are typed and directed. This is the single largest departure from Obsidian, where every edge means the same thing (namely: nothing).

| Type | Meaning | Created by |
|---|---|---|
| `child-of` | Structural containment. The default. | Pressing Tab on a selected item |
| `blocks` | A must finish before B can start | Drag with modifier, or Sweep |
| `relates-to` | Weak association | Manual drag, or accepted suggestion |
| `evidence-for` | A note that justifies a task/milestone | Sweep, or drag onto a milestone |
| `supersedes` | A replaces B; B settles immediately | Explicit action on near-duplicates |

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

**Critically: an item's project membership is what protects it from decay.** Project work is history worth keeping. Everything else is residue.

### 2.4 The Chore

Not a separate type — a *state* a task falls into. A chore is a task that, at the moment of completion, has no project, no children, and nothing links to it. It has served its purpose. It settles out of every default view within days and lives on only in search.

This is the retention model in one sentence: **the graph decides what was worth keeping, not the user.**

---

## 3. Retention & decay

The most opinionated part of the design, and the part most likely to lose user trust if it is wrong. Rules:

**R1 — Nothing is ever deleted by the system.** Decay only affects *visibility*. Deletion is a manual, explicit, single-item action.

**R2 — Three visibility tiers.**

- **Active** — appears in canvas, project, and Now views.
- **Settled** — hidden from all default views. Reachable by search, by the archive browser, by following a link, and by time-travel. Files stay on disk, unchanged, still valid Markdown.
- **Deleted** — user-initiated only. Tombstoned for 30 days, then the file is removed.

**R3 — What settles, and when.**

| Situation | Settles |
|---|---|
| Task done, no project, no children, nothing links to it (a chore) | 3 days after completion |
| Task done, belongs to a project | never — it is project history |
| Note never edited, never linked, never revisited, not in a project | 30 days after creation |
| Note linked to anything active | never |
| Anything `pinned` | never |
| Milestone | never |
| Item explicitly archived during Sweep | immediately |

**R4 — Settling is visible and reversible.** A weekly digest names what settled. One click restores. The first time an item settles, the app explains itself.

**R5 — Decay does not require the Sweep.** If the user never triages a single day, the system must still keep itself clean on its own. See §5.1.

### 3.1 Weight

A derived score, recomputed cheaply, that drives ordering and dimming as well as decay:

```
weight = base(kind)
       + 0.5 · inbound_links
       + 0.3 · outbound_links
       + 1.0 · (project ? 1 : 0)
       + 0.8 · revisits_last_30d
       + 2.0 · (pinned ? 1 : 0)
       − 0.02 · days_since_touch²   (capped)
```

Weight is a *display and lifecycle* signal. It is deliberately **not** priority — see §7.

---

## 4. The Canvas (the daily surface)

The default screen. Opens on today. Infinite, pannable, zoomable.

### 4.1 Capture

- **Click anywhere and type.** That is the whole capture flow. An item exists the moment a character is typed; there is no save, no confirm, no destination picker.
- **Enter** commits and creates a sibling below, aligned. Typing a list is typing a list — but every line is its own entity in the graph.
- **Tab** on a selected item creates a **child**, indented and edge-connected. This is the primary structuring gesture and it should feel exactly like outlining, because outlining is a motion people already have in their fingers.
- **Shift+Tab** promotes.
- **Escape** deselects; the item stays where it is.
- A global capture hotkey drops an item on today's canvas from anywhere in the OS.

### 4.2 Spatial semantics

Position is meaningful but never binding:

- Proximity implies relation → faint suggested edges, one click to accept.
- Vertical stacking with alignment reads as a list.
- Dragging one item onto another offers: *make child* / *link* / *merge*.
- Lasso selection groups; grouping a selection creates a **cluster** — a soft, unnamed container that can later become a project.

Layout is never rearranged by the system without an explicit user action ("tidy", "auto-arrange"). The mess is the user's; the app does not clean it up behind their back.

### 4.3 Canvas time

The canvas is scoped to a day, but it is not a wall. Unresolved items **carry forward** to tomorrow's canvas in a "carried" band along the top edge, dimmed slightly, keeping their relative arrangement. Nothing is stranded on a past day where the user will never see it again.

---

## 5. The Sweep (end-of-day)

An optional, resumable, keyboard-driven triage pass over today's items. Target: **under 90 seconds for a normal day.**

One item (or one suggested cluster) at a time, with actions on single keys:

| Key | Action |
|---|---|
| `1–9` | Assign to a suggested project |
| `N` | New project from this cluster |
| `A` | Archive (settle now) |
| `D` | Mark done |
| `→` | Carry forward, decide later |
| `M` | Promote to milestone |
| `P` | Pin |
| `space` | Skip |

The Sweep leads with **clusters, not items** — it proposes "these six things look like one thing", and accepting assigns all six at once. Most of a day should be dispatched in a handful of keystrokes.

### 5.1 The Sweep must be optional

A daily ritual is a commitment, and this app's target user is precisely the person for whom daily rituals fail. **Design constraint: the app must remain usable and uncluttered for someone who never once opens the Sweep.** Decay (§3), carry-forward (§4.3), and clustering (§6) all run regardless. The Sweep makes the system better; it is never load-bearing.

Corollary: there is no streak, no nag, no guilt UI. If the Sweep is skipped for a week, opening it should offer "just today" as the default and "the whole backlog" as a deliberate choice.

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

- **Suggest-only.** Clustering never moves, merges, reassigns, or archives anything on its own. Ever. One wrong autonomous move destroys trust in the whole system.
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
        − 0.2 · staleness_penalty        // repeatedly deferred → maybe it's not real
```

- The **staleness penalty** is deliberate. A task deferred nine times is usually a task that should be dropped or broken up. After the fifth defer, the app asks once: *"still real?"* → break down / drop / pin.
- Dragging to reorder the Now list is a training signal, not just a sort.
- Due dates are optional and never invented by the system.

---

## 8. The graph, used properly

Obsidian's graph is a poster. This one is a workspace. Because edges are typed and directed (§2.2), the graph can answer questions and drive views:

- **Blocking chains** — "what is actually stopping milestone X?" is a graph traversal, rendered as a path.
- **Milestone roll-up** — completion computed from descendants; a milestone can never be "done" with open blocking children.
- **Orphan detection** — notes attached to nothing are decay candidates and cluster candidates.
- **Time travel** — a scrubber replays the graph's state on any past date, using the event log (§9.3). "What did this project look like in June?" is a first-class question.
- **Project extraction** — select a subgraph → promote to project, edges intact.
- **Query views** — saved graph queries as views (`kind:task AND project:api AND blocked-by:*`).
- **Local graph in the inspector** — every item shows its immediate neighbourhood, one hop, always.

---

## 9. Storage: files, not a database

Source of truth is a folder of Markdown on the user's disk. A **vault** is portable, greppable, git-able, and openable in Obsidian.

```
vault/
  items/2026/08/01J7X8N5K9-call-dentist.md
  canvases/2026-08-25.canvas          # JSON Canvas
  projects/api-rewrite.md
  .messynotes/
    events/2026-08-25.ndjson          # append-only event log
    index.sqlite                      # derived cache, disposable
    embeddings.bin                    # derived cache, disposable
```

### 9.1 Item file

```markdown
---
id: 01J7X8N5K9
kind: task
status: open
created: 2026-08-25T09:14:02Z
due: 2026-08-29
project: api-rewrite
links:
  - {type: child-of, to: 01J7X8M2A1}
  - {type: blocks,   to: 01J7X8P0Q4}
---
Call the dentist about the referral
```

Frontmatter carries **current state** so plain Markdown tools and Obsidian see something sane. Wikilinks are mirrored into the body (`[[01J7X8M2A1]]`) so Obsidian's graph and backlinks work without MessyNotes.

### 9.2 Canvas file

Use the **JSON Canvas** open format (the one Obsidian ships), so a MessyNotes canvas opens in Obsidian and vice versa. Item nodes are file references, not embedded text — position lives here, content lives in the item file, and neither pollutes the other.

### 9.3 Event log

An append-only NDJSON stream per day is the **source of truth for time**: created, edited, linked, unlinked, due set, **due changed**, status changed, resolved, archived, restored.

```json
{"t":"2026-08-25T09:14:02Z","item":"01J7X8N5K9","op":"due_changed","from":"2026-08-27","to":"2026-08-29"}
```

This is what makes §10's calendar and §8's time travel possible, and it is what frontmatter alone cannot give you. It lives under `.messynotes/` so Obsidian never sees it.

### 9.4 Index

SQLite, fully derived, rebuildable from the vault at any time. If the index and the files disagree, **the files win**. Never store anything in the index that does not exist in a file.

---

## 10. Screens

1. **Canvas / Today** — default. §4.
2. **Sweep** — end-of-day triage. §5.
3. **Projects** — list, sorted by momentum, with milestone progress bars.
4. **Project detail** — four tabs over one dataset:
   - *Board* — open work by milestone
   - *Graph* — the project's subgraph, typed edges, blocking paths
   - *Timeline* — created / edited / due / due-changed / resolved along a time axis; this is the "when did this actually happen" view, and due-date churn is drawn explicitly because repeated slippage is the signal that a plan is wrong
   - *History* — everything ever resolved here, permanent, searchable
5. **Now** — the capped 5, plus ranked candidates. §7.
6. **Calendar** — month/week over the event log; not a scheduler, a record.
7. **Archive & Search** — full-text over everything including settled items; the promise that decay is safe.
8. **Inspector** — a panel, not a page: item detail, local graph, full history.

---

## 11. Scope

**v0 — Capture (nothing else matters if this is wrong)**
Canvas, items, Tab/Enter structuring, kind inference, Markdown vault, JSON Canvas, carry-forward, search.

**v0.5 — Structure**
Projects, milestones, the Sweep, typed links, decay & settling, archive.

**v1 — Sense-making**
Project screen with all four tabs, event log + timeline + calendar, Now list & computed urgency, graph queries.

**v1.5 — Assistance**
Local embeddings, clustering suggestions, proximity-suggested links, duplicate/supersede detection, rejection learning.

**v2 — Reach**
Mobile quick-capture, vault sync, time-travel scrubber, plugin/API surface.

---

## 12. Technical direction (proposed)

- **Shell:** Tauri (Rust) or Electron desktop app. Local-first, file-system access, global hotkey. Desktop before mobile — capture on mobile is a v2 satellite, not the primary surface.
- **UI:** TypeScript + React. Canvas rendered on a scene graph with virtualisation; evaluate `tldraw` and `React Flow` against a bespoke renderer, with typed edges and ~5k visible nodes as the benchmark.
- **Data:** files as truth (§9), SQLite (FTS5) as derived index, file watcher for external edits so Obsidian and MessyNotes can be open at once.
- **ML:** ONNX Runtime with a small sentence-embedding model, on-device.
- **Testing:** the vault format needs a conformance suite from day one — round-trip every item and canvas through write→read→write and assert byte stability. Interop is a promise that quietly breaks.

---

## 13. Risks

| Risk | Mitigation |
|---|---|
| The Sweep is a daily ritual, and rituals fail for exactly this user | §5.1 — the app must work fully without it |
| Auto-decay hides something that mattered | Never delete; weekly digest; one-click restore; explain on first occurrence |
| Clustering guesses wrong and erodes trust | Suggest-only, always; remember rejections; confidence gate |
| Canvas becomes its own mess at scale | Carry-forward band, decay, zoom-dependent detail, "tidy" as an explicit action |
| Markdown + spatial + typed graph is a genuine format tension | Split concerns: content in MD, layout in JSON Canvas, time in the event log |
| Scope. All of §10 is a large app. | v0 is *only* capture, and v0 must be independently pleasant to use |

---

## 14. Open questions

1. **Is `question` a real kind, or a task with a flag?** It carries its own resolution semantics (answered → creates a note), which argues for real. Cutting it simplifies v0.
2. **Do notes carry status at all?** Currently no. But "this note is no longer true" is a real state, and `supersedes` may not fully cover it.
3. **Should projects nest?** Sub-projects are convenient and are also how project trackers become bureaucracies. Current answer: no — milestones provide the intermediate level.
4. **Is the canvas per-day, or continuous with a day filter?** Per-day is simpler and gives the Sweep a natural unit. Continuous is closer to how a physical desk actually behaves.
5. **What happens to an item in two clusters?** Multiple project membership, or one primary plus soft associations? Current answer: one project, many `relates-to` edges.
6. **Retention defaults** — are 3 days (chores) and 30 days (orphan notes) right, or should decay be adaptive to how much the user actually captures?
7. **Vault compatibility ceiling** — how much do we bend the format for Obsidian? Full interop constrains the model; a proprietary format frees it. Current stance: constrain the format, because portability is a trust feature.
