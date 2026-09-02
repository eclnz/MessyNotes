# messynotes — Canvas Interaction Model Spec

**Version:** 1.3 draft · **Target:** Desktop (mouse + keyboard); touch deferred
**Scope:** How objects are created, linked, arranged, focused, filtered and retired on the canvas. Visual styling, data model and sync are out of scope.
**Scale target:** 100+ nodes — many small dependency chains, dozens of people and places.
**Product shape (v1):** single-user, local-first, in-app notifications only, read-only calendar import.

---

## 1. Principles

1. **Automatic layout.** The user never positions objects. Placement is computed from time, links, focus and view. (Manual override is parked.)
2. **Focus-driven density.** Showing everything at once is a failure state. The canvas shows a relevant neighbourhood and lets the user expand outward deliberately.
3. **Link from the object, not just the sidebar.** Linking is a first-class canvas action.
4. **Nothing is ever prevented.** Dependencies inform. A task with unmet prerequisites is **waiting** — dimmed and labelled — but always completable, always editable. The words "blocked" and "locked" do not describe any behaviour in this product.
5. **Good defaults, configurable views.** Every view ships with rule-based defaults; users tune them in a Views settings tab.

---

## 2. Object types

| Object | Canvas node? | Checkbox | Can link to | Notes |
|---|---|---|---|---|
| Task | Yes | Yes | Task, Event, Note, Person, Location | Has due, scheduled, recurrence, subtasks (§10) |
| Note | Yes | No | Task, Note, Person, Location | Same card as Task minus checkbox and date metadata |
| Person | Yes | — | Task, Note | Compact pill node; may render as mirrors (§5.3) |
| Location | Yes | — | Task, Note | Compact node with address; may render as mirrors |
| Event | Yes | — | Task, Event, Note, Person, Location | Something that **will happen**, not something to do (§20). Date/time, optional duration, recurrence |
| Project | Yes (region) | — | Person, Location | Visible container; nests up to 3 levels (§5.5) |

### Link types
- **Dependency** — directed, between Tasks and Events in any combination (Task→Task, Task→Event, Event→Task). Arrow. Acyclic (enforced).
- **Connection** — undirected, links an object to a **Person, Location or Note**. Plain line. A connection means "this involves that": who, where, and what to refer to. It is deliberately *not* a way to say two tasks are related — that's what projects are for.
- **Project membership** — a Task/Note belongs to at most one Project (§5.5). Members are implicitly related; no line is drawn, they are arranged together instead. There is **no undirected Task↔Task link** — use a Project.

---

## 3. Creating, editing, deleting

### 3.1 From the canvas
- **Double-click empty canvas** → new blank card in Editing state at the click point (initial hint only; layout takes over).
- **Right-click empty canvas** → *New task · New event · New note · New person · New location · New project*.
- **Right-click a card → "Add dependent task"** → new Task pre-linked as a dependent.

### 3.2 The Inbox
- Collapsible **Inbox** panel (left edge) for quick capture. `Enter` = Task, `Shift+Enter` = Note. **Events are never inboxed** — they are created directly on the canvas, since an event's date is a fact rather than a decision. Items are unlinked, unprojected and hidden from the canvas until placed.
- **Out:** drag an item onto a card body → connection; onto a Task edge → dependency; onto a project region → membership; onto empty canvas → placed unlinked (appears in the "No date" column if undated).
- **In (two-way):** drag a canvas card onto the Inbox panel to **un-place** it. This removes project membership and hides it from the canvas; **links are kept** and shown as a small count on the Inbox row. Dependents of an inboxed task remain "waiting" on it. Confirm if the card has dependencies ("Move to Inbox? 2 tasks depend on it").
- Inbox items with links show a ↗ icon; hovering lists what they're linked to. **Dates are kept** while inboxed, so an inboxed task can still be overdue: the Inbox row shows the same red date pill as a card, and the panel header shows a count of overdue inbox items even when collapsed.
- **Sort is user-configurable** (panel header): newest first (default), oldest first, due date, or manual drag order. The choice persists.

### 3.3 Editing
- Click title/body on a focused card → inline Editing. `Enter` commits, `Esc` cancels, `Tab` next field.
- Dates, recurrence, people, locations edit in the right sidebar (card chevron opens it).

### 3.4 Auto-detection (assist, not automation)
- On commit, title + notes are scanned for people, dates, locations.
- Matches appear as **inline suggestion chips** under the card. One click accepts, ✕ dismisses. Nothing links without confirmation.

### 3.5 Deleting
- `Delete`/`Backspace` on a focused card, or right-click → *Delete*.
- **No links:** deleted immediately with an *Undo* toast (10 s).
- **Has links:** confirmation dialog listing what will be affected:
  - "3 dependents will lose a prerequisite — reconnect them to this task's prerequisites? [Yes / No, just remove]"
  - Connections are simply dropped. Deleting a task never deletes the people, places or notes it referenced.
- Deleting a Person/Location with links: same confirm; linked tasks keep their other links.

---

## 4. Linking

### 4.1 Link mode (primary)
1. Select one card **or multi-select several** (`Shift+click`, or drag-lasso on empty canvas). Selection is cleared when the view changes — carrying it across views isn't worth the complexity it creates. The action row shows: **Link · Depends on · Edit · Complete · More**.
2. Click **Link**. Source card(s) get a pulsing outline; cursor becomes a crosshair; valid targets brighten, invalid dim. A floating **Link bar** appears at the bottom: *"Linking 2 tasks · 0 selected · [Done] [Cancel]"*.
3. Click targets to **select** them — each gets a numbered badge and a dashed preview line. Clicking again deselects. **Nothing is committed yet.**
4. The user may **pan, zoom and scroll freely** while in Link mode; it persists until explicitly ended. Typing opens a search popover to add off-canvas targets (pulled into view as **previews** until committed). **A preview is an affordance of the mode, not a placement:** on cancel every preview withdraws; on commit a preview stays only if it passes the current view's filters, and otherwise withdraws too, with a toast — "Linked to 2 items not shown in this view". Link mode never smuggles an object past a filter.
5. A **Project** is a valid target: committing assigns the source(s) to that project (moving them out of any previous one, with a note in the Link bar: "2 tasks will move from *Warehouse run*").
6. **Done / Enter** commits all source × target links in one operation (one undo step). If the batch exceeds **20 links**, a confirm shows the count first. **Esc / Cancel** discards.
7. Mode exits on commit or cancel only.

### 4.2 Dependency mode
- Triggered by **Depends on** (or right-click → *Depends on… / Leads to…*). Same select-then-commit flow; **Tasks and Events are valid targets**, in any combination (Task→Task, Task→Event, Event→Task, Event→Event).
- *Depends on* creates `target → source`; *Leads to* creates `source → target`.
- With multiple sources, every selected source gets the same prerequisites.
- **Cycle check on commit:** any link that would create a cycle is refused with a toast naming the path ("Refused: C → A → B → C"). Non-cyclic links in the same batch still commit.
- Duplicate links are silently ignored.

### 4.3 Dragging (secondary linking method)
Dragging never sets position — the canvas is auto-laid-out. A drag is a **gesture whose meaning is decided by the drop target**. On release the card animates to wherever layout puts it.

| Drag source | Drop target | Result |
|---|---|---|
| Task, Event or Inbox item | **Top edge of a Task or Event** | Dragged object becomes a **prerequisite** of the target |
| Task, Event or Inbox item | **Bottom edge of a Task or Event** | Dragged object becomes a **dependent** of the target |
| Any object or Inbox item | **Body of any card** | **Connection** |
| Card or Inbox item | **Project region** | **Membership** (moves out of previous project) |
| Card | **Empty canvas** | Removes project membership if it had one; otherwise snaps back |
| Task or Note | **Inbox panel** | Un-places it (§3.2): leaves project, hidden from canvas, links kept. **Events cannot be inboxed** — an event has a date whether or not you're ready for it |
| Project region | anything | **Not draggable** — re-parent via the sidebar *Parent project* field |

**Feedback while dragging**
- Drag starts after 4 px of movement; the card lifts (shadow + slight scale) and its links follow as dashed lines.
- **Layout is frozen for the duration of the drag.** Nothing re-solves and nothing animates while the pointer is down, so a target cannot slide out from under the cursor — which is what makes resolve-on-release safe in a crowded grid. Anything that would have triggered a re-solve meanwhile (an occurrence materialising, midnight passing, an import arriving) is queued and applied on release, batched with the drop's own re-solve into a single animation.
- **The drop is resolved on release, not on hover.** Targets arm instantly as the pointer passes over them — highlight only, nothing commits — so the user can sweep across a crowded time grid freely and simply release over the one they want. Whatever is armed at the moment of release is what happens; no hold delay and no extra confirm step. Every drop still gets a 10 s *Undo* toast.
- Armed feedback: Task edges show a 12 px band (top = "before", bottom = "after") with a label; card bodies glow; regions get a tinted fill and their title bar reads "Add to *Warehouse run*".
- Invalid drops (cycle, self, exceeding depth, dropping a Note on an edge — Notes have no dependencies) make the target **shake and show a tooltip** ("Would create a cycle: A → B → A"). The card snaps back.
- `Esc` mid-drag cancels. Multi-select drag applies the same rule to every dragged card; the tooltip reports the count ("3 tasks → prerequisites of *Call Leighton*").
- Dropping a Task onto a Task inside another project creates the dependency but **does not** change membership.

### 4.4 Removing links
- Hover a line/arrow → thickens, shows ✕ at midpoint. Click to remove (undoable).
- Or remove the chip in the sidebar.
- Multi-select cards → right-click → *Unlink selected from each other*.

### 4.5 Dependency state
- Task with incomplete prerequisites: **dimmed (~60%)** + "waiting on N" label. If any prerequisite is in the Inbox, the label reads "waiting on 2 (1 in Inbox)"; clicking it offers *Place on canvas* to pull that item out of the Inbox into the current view. Still completable; completing shows an *Undo* toast.
- Arrow from a prerequisite due **after** its dependent is drawn in a **warning colour** (scheduling conflict). Hover explains.
- **The warning is computed from dates, never from screen position.** An arrow warns iff the prerequisite's effective date (§19.2) is later than its dependent's. Layout devices that move a card for presentation — the Overdue column (§19.5), the "No date" column — never create or suppress a warning. Where either end is undated no comparison exists, so no warning is shown.

---

## 5. Layout

### 5.1 Layout modes (per view, switchable in the canvas toolbar)
| Mode | X axis | Y axis | Use |
|---|---|---|---|
| **Time + Spring** (default) | Due/scheduled date, left → right | Spring layout by links | Everyday; shows *when* and *what it's connected to* |
| **Spring only** | Force-directed | Force-directed | Exploring relationships; People/Places views |
| **Time grid** | Date columns | One row per chain, sorted by earliest due | Dense planning; no springs |

- **Time position** uses the **due date** when one exists, falling back to the scheduled date (full rules in §19). Tasks with both show a faint tick at the scheduled date.
- **Time of day** affects position only at the deepest zoom (hour granularity); at day/week/month granularity, tasks sit in the day column and the time shows on the card.
- **Undated tasks** occupy a **"No date"** column at the far right (setting: far left as "backlog").
- Time axis granularity adapts to zoom: days → weeks → months. Column headers stick to the top edge.
- Dependency arrows flow with time; backwards arrows are the warning colour (§4.5).
- Cards in an **inferred** position (§19.2) sit on the axis without being dated. They are placed relative to their chain, never given a date, and are drawn so the difference is visible.
- **The Overdue column (§19.5) is order-preserving**: everything in it is older than Today, and it sorts oldest-first, so the axis still reads left-to-right by date and no spurious backwards arrows arise from the grouping. The "No date" column is the one place where horizontal order carries no date meaning.

### 5.2 Clustering (large graphs)
- **Clusters are defined by dependency chains only.** A connected set of dependency arrows — between Tasks, Events or both — is one cluster. An event that links two otherwise separate chains merges them, which is intended: it is a real dependency. Shared People/Places never merge clusters — they render as mirrors (§5.3). Projects group clusters spatially without merging them.
- **A cluster that spans two projects is rendered split, not moved.** Cluster membership is decided by dependency; region membership by project. Each region renders the portion of the cluster belonging to it, and the arrow crosses between them; any members with no project lay out on open canvas and the arrow crosses from region to canvas the same way. Collapse is evaluated per region, so one side may be collapsed while the other is expanded; a collapsed side shows the crossing arrow entering or leaving its summary card. Cross-region arrows are drawn in a layer above regions — never under a region's fill — and route around an intervening region on whichever side is shorter.
- Collapse triggers on **viewport density**, not raw node count, so zooming out collapses and zooming in expands naturally. Density is expressed as **coverage**: the fraction of the viewport that node area would occupy at the current zoom. **Default: collapse above 45 % coverage**, tunable per view. Coverage is used rather than an absolute nodes-per-pixel figure because it is zoom-invariant and scales with card size, so changing the card design doesn't silently change when clusters collapse. Clusters **collapse into summary cards** ("Warehouse run · 4 tasks · 2 people · next due Tue"). Click to expand in place; `Shift+click` to expand all. Focus (§6) always expands the focused cluster.
- Layout is incremental: only affected clusters re-solve on a change. Unaffected nodes don't move.
- Overlap is resolved with a collision pass after springs settle; cards never overlap at rest.

### 5.3 Mirrors
- A Person/Location linked into multiple clusters renders as a **mirror in each cluster**, so no long cross-canvas lines by default.
- Each mirror shows a small **×N** badge. Hover → all mirrors pulse; click badge → temporarily draws lines between mirrors and their tasks; focusing the person (§6) collapses mirrors into one hub with all tasks arranged around it.
- Mirrors are one object: editing any mirror edits the person.
- Inside a project region, a person linked to several of its clusters appears **once per project**, not once per cluster.

### 5.4 Animation
- All layout changes animate over ~250 ms (ease-out). Batch changes (e.g. Link commit of 12 links) animate once, not per link.
- Newly created nodes fade + scale in; deleted nodes fade out before layout re-solves.
- Setting: *Reduce motion* → instant snaps.

### 5.5 Projects
- A Project is a **visible region** on the canvas: rounded container with a title bar, member count, and next-due summary. Members (tasks, notes, sub-projects) are laid out inside it using the view's layout mode; the region auto-sizes to fit.
- **Nesting:** projects may contain projects, **max 3 levels**. A task belongs to exactly one project (or none); it belongs to ancestors implicitly. Nested regions render inset with a lighter border.
- **Assigning:** (a) Link mode with the Project as target (§4.1); (b) **drag** a card into the region (§4.3); (c) sidebar *Project* field. Dragging out to empty canvas removes membership (confirm if the task has dependencies inside).
- **Re-parenting a sub-project** is done only via its sidebar *Parent project* field. Regions themselves are not draggable — this keeps regions stable as spatial anchors.
- **Depth limit:** any action that would exceed 3 levels (drag, Link, sidebar) is refused; the target region shakes with the tooltip "Projects can only nest 3 deep".
- **Empty regions** stay on the canvas as-is (a small "Empty" label in the header) until the user deletes them; nothing auto-collapses or prompts.
- **People and Locations** transcend projects but can also be **members**. Membership is shown in the region header as avatar/pin chips, ordered by involvement (how many of the region's members they are linked to), and includes anyone who is a member of a child project. **Chips wrap to at most two header rows**; beyond that the row ends with a "+12" chip opening a popover with the full list. The header is a summary — the complete list lives in the sidebar, and a header should never push its own contents down the canvas. A person's sidebar lists their projects; a project's sidebar lists its people/places with "via *sub-project*" where inherited. Linking a person to a task does **not** auto-add them to the project; the header offers a one-click "Add to project" chip when a linked person isn't yet a member.
- **Creating:** right-click empty canvas → *New project*; or multi-select cards → right-click → *Group into project* (prompts for a name, region wraps them).
- **Dependencies across projects** are allowed and drawn as arrows leaving one region and entering another. They **do not** merge the projects.
- **Collapse:** a region's title bar has a chevron; collapsed, it becomes a summary card (like a cluster). Collapse state is per view. Above the cluster-collapse threshold, deepest projects collapse first.
- **Due date is derived only** — earliest and latest dates across all members (including children), shown in the header as a span. Recurring members contribute **only their materialised and current occurrences**, never their infinite projection, so the span stays finite. Projects have no date field of their own; to express an intended end date, add a final milestone task with that date.
- **Completion:** a project has no checkbox and is **never auto-completed or prompted**. Projects are ongoing containers — all their current tasks being done usually means the user hasn't added the next ones yet, not that the project is finished. The header shows progress (done/total) and, when everything is done, a quiet "all clear" marker. Archiving a project is always a deliberate action (right-click → *Archive project*), which archives the region and its members.
- **Time layout inside a region** uses the same global time axis, so a project region spans horizontally from its earliest to latest member.
- **In Spring-only mode** there is no time axis to give a region extent, so a region renders as a rounded hull around its members, with a containment force pulling members toward the group centroid and a repulsion between sibling regions. Nested regions are hulls within hulls. A region with fewer than two visible members degenerates to a labelled tint behind the single card rather than a hull.
- **Archiving a region with an incomplete member that something outside depends on** is allowed — nothing is ever prevented (§1.4) — but confirms first and names the consequence: "3 tasks outside this project are waiting on 2 members. Archiving marks them clear." (An archived prerequisite counts as satisfied, §8.3.)

### 5.6 The force model

Spring constants are a tuning problem, but the model they tune is not. Time + Spring is deliberately **not** a general force-directed layout:

- **X is pinned by date, not by a force.** Only Y is solved. This turns the everyday case into a one-dimensional problem per column, which is both far cheaper and far more stable than a free 2-D solve.
- **Y forces:** dependency edges pull their endpoints toward the same Y (rest length 0, stiffness `k_dep`); connection edges do the same, weaker (`k_conn ≈ 0.3 · k_dep`), so chains dominate the shape and people don't drag them around. Nodes repel in Y **only against nodes in the same or an adjacent column** — anything further apart in X cannot overlap, so it need not be computed.
- **Clusters repel each other in Y**, which is what makes a chain read as a roughly horizontal band.
- **Project members** get a containment force toward their region's Y band.
- A **collision pass** runs after the springs settle; cards never overlap at rest (§5.2).

Acceptance criteria for the tuning, so "feels right" has a definition:
1. Settles in under ~120 ms for 200 visible nodes.
2. No overlaps at rest, at any zoom.
3. A dependency chain of any length reads as a band, not a staircase.
4. **A single change moves nothing outside its own cluster by more than 2 px.** Incremental stability matters more than an optimal arrangement — a layout that reshuffles the screen on every edit is unusable however pretty it settles.

One force exists purely to guarantee the solve terminates: **every node gets a weak spring back to its seeded position.** A node in no chain has nothing else acting on it but repulsion, which pushes without ever pulling back, so a crowded column drifts apart indefinitely and the layout never settles. Most nodes in a real vault are exactly that kind of node.

---

## 6. Focus

- **Click a card** → focus. Direct links (1 hop) arrange around it; everything else fades to a low-opacity backdrop.
- **Expand outward:** "+N more" badges on the perimeter, or `Shift+→`, bring in the next hop. **Collapse** with the "–" badge or `Shift+←`.
- **Filters win over focus.** Neighbours hidden by the current filter stay hidden; the focused card shows a muted badge "3 hidden by filter". Clicking the badge offers *Show for this focus* or *Edit filters*. The reveal is scoped to that one card and **clears as soon as focus moves elsewhere**; it never alters the view's filters.
- **Exit:** click empty canvas or `Esc`. Returns to the view's default layout.
- **Change focus:** click another card; re-centres with animation.
- Focusing a Person/Location merges its mirrors into one hub (§5.3).

### Navigation
- Scroll = pan; `Ctrl/⌘ + scroll` = zoom; `Space + drag` = pan.
- `Shift+1` fit all · `Shift+2` fit focus. Minimap appears when the graph exceeds the viewport.

---

## 7. Views and filters

Views are switchable lenses over one graph. Each has a default layout mode, filter set and arrow policy.

| View | Default contents | Layout | Arrows |
|---|---|---|---|
| **Active** | Incomplete tasks, upcoming and recently-passed events, notes; items completed or passed within the archive delay (dimmed) | Time + Spring | Dependencies; connections on focus |
| **Upcoming** | Dated tasks and events grouped Overdue / Today / This week / Later, plus **undated tasks that are *waiting*** (they have no date because something else must happen first) | Time grid | Dependencies |
| **Recent** | Created or edited in the last 7 days | Spring | Dependencies + connections |
| **People** | People as hubs, tasks around them | Spring | Connections |
| **Places** | Locations as hubs | Spring | Connections |
| **Projects** | Top-level project regions, collapsed by default | Time grid | Dependencies |
| **Archive** | Completed/archived | Time grid | On focus only |

### 7.1 Smart defaults (v1: rule-based)
Rules applied in order to decide what's emphasised (full opacity) vs backdrop in Active:
1. Overdue → always emphasised.
2. Due within 7 days → emphasised.
3. Tasks that became clear in the last 48 h (a prerequisite completed or an event passed) → emphasised.
4. Chains with any task edited in the last 7 days → emphasised.
5. Everything else → backdrop, or collapsed into cluster summaries.
Behavioural learning (recently used people, time-of-day patterns) is deferred to v2.

### 7.2 Filters (every view)
Object type (Task · Event · Note · Person · Location · Project) · Status (incomplete / waiting / clear / done / skipped / passed) · Date range · Linked to… · Show connections · Include archived.
Filter chips sit above the canvas; "Reset to defaults" appears when the set differs from the view's config.

### 7.3 Views settings tab

**Views are designed, not user-created.** Each is a considered way of analysing the graph — there is no "new view" button and no duplication. This keeps every view meaningful and keeps the switcher short.

Users can, per view:
- adjust **filters**, **layout mode**, **arrow policy**, **cluster-collapse threshold** and **"No date" column side**
- **hide** views they don't use and **reorder** the switcher
- assign a hotkey (`⌥1`–`⌥9`)
- **Reset to factory**

Archive delay is global (general settings), not per view. Changing one view's settings never affects another.

**In-view filter tweaks are sticky** — they persist across sessions until reset, with a "filters modified" chip beside the filter bar as a reminder and a one-click reset.

---

## 8. Completion and archive

*(Recurrence behaviour lives in §19.4 — occurrences are projected from a rule and materialise on touch. Nothing is "spawned" on completion.)*

1. **Complete** via checkbox/action row → Completed state, dimmed, stays in place. Dependents become *clear* and un-dim immediately.
2. Auto-archive after the **global archive delay** (default 3 days) — archiving is a property of the object, not of the view you happen to be looking through. A per-object override is available in the sidebar. Hover hint: "Archiving in 2 days". Undo complete any time before archive.
3. **An archived prerequisite counts as satisfied** — archiving is the end of an item's life, so dependents go *clear* and un-dim. Archiving an **incomplete** item with live dependents confirms first ("2 tasks are waiting on this — archive anyway?"). Archiving a **project** applies the same rule across all its members at once (§5.5).
4. **Restore** from Archive (right-click) returns the item to Active as incomplete, links intact. If its prerequisites are also archived, a prompt asks: **"Restore just this task"** (prerequisites shown as dashed **archived stubs**) or **"Restore its prerequisite chain"**.
5. **Events** follow the same path with different triggers: an event enters its *passed* state on its own date (§20.3), stays visible for the archive delay, then archives. Events are never completed.
6. **Ending a recurring series:** the sidebar's *End series* action (or *Delete series*) stops the rule from projecting further occurrences. Materialised past occurrences remain in Archive. Ending a series is distinct from skipping a single occurrence (§19.4.3).
7. **Notes** never complete; they archive manually (right-click → *Archive*).
8. **Projects** are never auto-completed (§5.5); archive them deliberately.

---

## 9. Keyboard summary (desktop)

| Key | Action |
|---|---|
| `N` / `Shift+N` | New task / note at cursor |
| `E` | New event at cursor |
| `Shift+click` / lasso | Multi-select |
| `L` | Link mode for selection |
| `D` | Depends-on mode |
| `Enter` (in Link mode) | Commit links |
| `Space` (card focused) | Toggle complete |
| `Space + drag` (no card focused) | Pan |
| `⌘⌫` | Skip this occurrence (recurring only) |
| `\\` | Toggle List mode |
| `⌘⇧T` | Instantiate template |
| `Delete` | Delete (confirms if linked) |
| `Esc` | Cancel mode / exit focus / close sidebar |
| `Shift+→` / `Shift+←` | Expand / collapse one hop |
| `Shift+1` / `Shift+2` | Fit all / fit focus |
| `⌥1`–`⌥9` | Switch view (assignable per view in settings) |
| `T` | Cycle layout mode |
| `/` | Search all objects |

---

## 10. Subtasks

- A Task may hold an ordered **checklist of subtasks** (title + checkbox only — no dates, links, or subtasks of their own).
- On the canvas the card shows only a **collapsed count** ("3/5"). Clicking it **opens the subtask list in the sidebar**, not on the card — the card's canvas footprint never changes, so no layout reflow is triggered.
- The sidebar subtask list supports add, reorder (drag), check, and ⋯ → *Promote to task*. The card's count updates live.
- Subtasks do not affect the parent's completion automatically; checking the last one shows a "Complete this task?" prompt.
- **Promotion:** a subtask's ⋯ menu → *Promote to task*. It becomes a full Task, **linked as a prerequisite of its parent**, inherits the parent's project, and is removed from the checklist. Undoable as one step.
- Promoting inside a **recurring** task materialises that occurrence (§19.4) and produces a **one-off** task attached to it; the series and its other occurrences are unaffected.
- Promoting a **checked** subtask, or any subtask inside a **completed** parent, produces an already-complete task. The parent is never reopened by promotion.
- Guidance for users (empty-state copy): use subtasks for steps with no date and no links; use dependent tasks when a step has its own timing, people or place.

---

## 11. Search

- `/` or the toolbar field opens search. Matches titles, notes, people, locations, project names and subtask text.
- Results list as you type, ranked: exact title > title prefix > person/place name > notes body. Each row shows type, project and date.
- **Enter (or clicking a result) jumps to and focuses the top match** — the canvas pans/zooms to it and enters the standard focus state (§6). Non-matching objects go to backdrop as usual, not hidden.
- If the match is hidden by the current view's filters, it is **revealed in place** with a chip: "Shown despite your filters". The chip clears when search ends. The only exception is an **archived** result, which has no representation in the current view — search switches to Archive and says so.
- `↓`/`↑` move through results, each previewing focus on the canvas.
- **`Esc` returns to the pre-search view**, filters, focus and scroll position — including undoing any view switch search made. Committing an edit on the found object ends the search; `Esc` then only exits focus.
- Search never mutates filters.

---

## 12. Undo / redo

- **One global, ordered timeline.** `⌘Z` / `⌘⇧Z`. Every mutation is one entry: create, edit, delete, link commit (a whole batch = one entry), project assignment, complete, archive, restore, promote, template instantiate.
- **Undo restores context, not just data.** An entry records the view, filter set and focus target active when the change was made; undoing switches back to that view and focus so the user sees what changed. A toast names it: "Undid: linked 3 tasks to Leighton — back in *Active*".
- **Every undo navigates**, including rapid repeats — the user always sees the thing being undone. Navigation animations shorten to ~80 ms when undos arrive within 400 ms of each other so a held `⌘Z` doesn't feel like a slideshow.
- **Only user actions create entries; undo restores the whole resulting state.** Automated side effects — self-cleaning project membership (§5.5), occurrences materialising, derived dates recomputing — are never separate entries. They are part of the entry for the action that caused them, and undoing that action reverses them too.
- **A missing context never blocks an undo.** The data change always applies; the navigation is best-effort. If the recorded view has since been hidden or reset away, the undo lands in the current view; if the recorded focus target has since been deleted, nothing is focused and the canvas fits to the objects the undo changed instead. The toast says so: "Undid: completed *Call Leighton* — its view is hidden, showing in *Active*."
- Pure navigation (panning, zooming, changing view, changing focus) is **not** on the timeline.
- Layout positions are never undone — they are always derived (§5).
- History depth: 100 entries, persisted locally across sessions.

---

## 13. Notes, attachments and paste

- **Notes serve double duty as reference objects.** A Note can hold URLs and files, be linked to many tasks, and live in a project — this is how shared references (a supplier's details, a spec PDF) are represented once rather than copied.
- A Note linked across several clusters **renders as mirrors**, exactly like People and Locations (§5.3): one mirror per cluster, ×N badge, merging into a single hub when focused. Reference Notes need no special layout rule.
- **Quick attach** is also available on any card: the sidebar has an *Attachments* field for files and URLs that belong to that one object.
- Rule of thumb surfaced in the UI: attach to the card when only that task needs it; make a Note when two or more objects share it. The sidebar offers "Move to a linked note" when an attachment is added to a second card.
- **Paste behaviour on the canvas:**
  - A **URL** → creates a Note with fetched title, favicon and preview; the raw URL is kept. If a card is focused, the Note is created and linked to it.
  - **Plain text, multi-line** → suggestion panel offering one Task per line, with detected people/dates/locations as chips to confirm (§3.4). User picks which lines to create.
  - **A file** → attaches to the focused card, or creates a Note if nothing is focused.

---

## 14. Templates

- **Creation:** right-click a project or any dependency chain → *Save as template*. Prompts for a name; stored in a Templates panel.
- A template captures: task/note/event titles and notes, subtasks, the dependency structure, project nesting, and **people and location links**. A recurring member stores its **rule**, not its projected occurrences; the rule is re-anchored to the new start date on instantiate.
- **Relative dates:** each task's date is stored as an offset from the template's anchor (the earliest dated task). On instantiate, the user picks a start (or end) date and all dates shift together.
- **Instantiate:** from the Templates panel or `⌘⇧T`; the new chain/project appears in the current view, focused, with people and locations already linked. If a referenced person or location no longer exists, a **placeholder object** is created in its place (dashed border, "Unresolved — click to set"), keeping the structure intact. Placeholders **never hold anything up** — they carry a warning badge and appear in the project header count, nothing more.
- Templates are editable only by saving over them from an instance ("Update template from this project").

---

## 15. Calendar import

- Connect one or more calendars. Events **import once** as normal Event objects (§20) tagged with their source, and are **fully editable in messynotes** thereafter.
- **Local edits win permanently.** Editing an imported event detaches it from the source: later changes in the calendar no longer overwrite it. The card shows a small "edited locally — no longer syncing" note with an *Re-link to calendar* action that discards local changes and resumes updates.
- Unedited imported events continue to update from the source on each refresh, including cancellations (the event is removed, with a toast).
- **Time zones:** an imported event keeps the zone it was created in and displays in that zone, marked (e.g. "14:00 NZDT"). It is positioned on the axis by the true instant, so a foreign-zone event lands correctly relative to local items. Native events use local time and carry no marker.
- New events appearing in the source calendar import automatically; import is one-way — messynotes never writes back in v1.
- Per-view toggle: *Show imported events*. On by default in Upcoming, off elsewhere. Events created natively are always shown.
- Right-click an imported event → *Create task from this* makes an independent Task pre-linked to the event.

---

## 16. Notifications (in-app only, v1)

- **Due-soon and overdue indicators** on cards: a coloured date pill (overdue red, today amber, ≤3 days neutral-strong).
- **View badges** in the view switcher: count of overdue items on Active/Upcoming.
- **A daily "what changed" panel** on first open: newly overdue, newly cleared, tasks archiving today.
- No OS-level push, email or reminders in v1. Reminder scheduling is deferred with the recurrence engine's alarm data model kept compatible.

---

## 17. List mode (accessibility peer view)

- A **List view** is a first-class peer of the canvas, not a fallback: same data, same filters, same actions.
- Structure: grouped by project, then dependency order within a chain (prerequisites indented above dependents), with People/Locations as inline chips.
- Fully keyboard-navigable: `↑`/`↓` rows, `→`/`←` expand/collapse a chain or project, `Space` complete, `L` link (a search-driven picker, **one link at a time** — batch commit is a canvas affordance and doesn't transfer usefully to a list), `Enter` open sidebar.
- Screen-reader semantics: rows expose "waiting on 2 tasks", "3 of 5 subtasks", project and dates as label text.
- Every canvas action has a list equivalent; Link mode's canvas clicking is replaced by the picker. Anything that only works spatially is a bug.
- Toggle with `\` from any view; the list respects the current view's filters.

---

## 18. Storage (v1)

- **Local-first.** All data in a local store; the app works fully offline and loads instantly. No account required to start.
- Export/import as a single JSON file for backup and moving between machines.
- Sync and multi-device are deferred; the data model uses stable object IDs and per-object timestamps so a later CRDT/sync layer doesn't require migration.

---

## 19. Time model: scheduled, due, recurrence

### 19.1 The two dates

| Field | Meaning | Optional time | Recurs |
|---|---|---|---|
| **Scheduled** | When *I intend to work on it* | Yes | **Yes** — this is the recurrence field |
| **Due** | The **deadline** — when it must be finished | Yes | No, but derives from Scheduled (§19.3) |

- **Either may exist alone.** Scheduled-only = "I'll do this Monday, no hard deadline". Due-only = "must be done by the 29th, haven't decided when". Neither = undated, lives in the "No date" column.
- Times are **optional on both** and default to none (all-day). A time on Scheduled means "start around then"; a time on Due means "deadline is that moment", used for the overdue calculation.
- Setting a Due earlier than its Scheduled is allowed but flagged: the card shows a small conflict marker ("scheduled after deadline").

### 19.2 Position on the time axis
Resolution order for where a card sits (§5.1):
1. **Due** date (+ time at hour zoom) if present — the deadline is what matters spatially.
2. Otherwise **Scheduled** date (+ time).
3. Otherwise, if it is joined by **dependency** to something dated, a position **inferred from its chain**: one column before its nearest dated dependent, or one column after its nearest dated prerequisite, one column per hop.
4. Otherwise the **"No date"** column.

**Why step 3 exists.** Sending every undated item to "No date" is right for a loose thought and wrong for a chain: a chain whose members are only partly dated gets torn from one end of the axis to the other. It is not an edge case — in a representative vault half the items carry no date, and a milestone with dated children is the ordinary shape of a project. Inferring the position keeps the chain readable and keeps "No date" meaning what it should: things that genuinely aren't anywhere yet.

Three rules keep it honest:

- **Only dependencies infer position.** A connection to a person, place or note never moves anything — that is what §5.3's mirrors are for.
- **The axis makes room.** An inferred position that falls past the last dated column extends the axis rather than being clamped onto its own prerequisite's column, which would read as simultaneous.
- **An inferred position is not a date, and must not look like one.** The card carries no date pill, and its column tick is drawn dashed. Inference decides *where a card sits*; it never writes a date, and the item stays undated everywhere else in the app — in filters, in Upcoming, and in a project's derived span.

A task with both shows a **faint tick mark** at its scheduled position with a hairline back to the card, so you can see intent and deadline at once without two nodes.

### 19.3 Recurrence
- **Only Scheduled recurs.** The recurrence pattern (your existing Daily / Weekly / Monthly / Yearly builder with on/at/every) generates scheduled occurrences.
- **Due is derived by an offset** from each occurrence — e.g. "scheduled every Monday, due +2 days" gives a Wednesday deadline each week. The offset is set once on the series; a fixed non-recurring Due is not permitted on a recurring task (it would be a deadline the series outlives).
- An offset **longer than the interval** (weekly, due +10 days) is allowed but warned: "Deadlines will overlap — Monday's is still open when Tuesday's starts." Overlapping occurrences render side by side rather than stacked.
- **Working-day handling is part of the pattern**, not a global rule — the recurrence builder carries the options (every weekday, skip weekends, "on the last working day of the month", and an explicit "if it falls on a non-working day → skip / move earlier / move later"). No implicit skipping happens anywhere else.

### 19.4 Occurrences: projection and materialisation

A recurrence is a **rule**; occurrences are **projections of that rule**. Every occurrence is equally real as a date — what doesn't exist yet is any *state* attached to it.

- **Occurrences within the visible time range are shown and addressable** — no fixed lookahead, no ghosts. Zooming out to a year shows a year of Mondays; zooming into a week shows one. The user can complete, edit, link or add subtasks to any of them, including future ones.
- **An occurrence materialises on first touch** — it becomes a stored object only when something is done to it (completed, skipped, edited, linked, given a subtask, or rescheduled). Until then it is computed from the rule and stores nothing.
- Materialised occurrences are **exceptions** to the rule: editing one Monday's title or date doesn't affect the series. The card shows an "edited — differs from series" marker with *Reset to series*.
- **An occurrence de-materialises on exactly one path.** *Reset to series* discards the override, and if what remains carries no state the rule cannot reproduce — no completion, no skip, no links, no subtasks — the occurrence stops being stored and goes back to being computed. Anything else stays materialised for good, because completion, skips, links and subtasks are all things a rule cannot regenerate.
- Editing the **rule** re-projects all untouched occurrences and leaves materialised ones alone, warning how many will keep their overrides.
- This applies identically to recurring Tasks and recurring Events (§20.2); the only difference between them is what completion means, not how recurrence works.
- Nothing is pre-generated: what's drawn is computed from the rule for the range on screen.

#### 19.4.1 Favouring the current occurrence
- In **Active**, the **current occurrence** (the earliest incomplete one) renders at full strength; **future occurrences are dimmed** (~40 %) with a compact style. They remain clickable and completable — the dimming communicates "you probably meant this one", not a restriction.
- In **Upcoming**, all occurrences render equally; that view is about the future.
- Past materialised occurrences follow the normal completed/skipped/archived path.

#### 19.4.2 Completing out of order
- Completing a future occurrence while an earlier one is still incomplete prompts: **"Skip Monday 25 Aug?"** with *Skip* / *Leave it* / *Cancel*.
- Nothing is auto-skipped — the user always chooses.

#### 19.4.3 Skipped state
- **Skipped** is a distinct state from completed: the occurrence is struck through in a muted colour with a "skipped" label, and is excluded from completion streaks or counts.
- Available from the action row on any occurrence (`⌘⌫`), from the out-of-order prompt above, and from an overdue occurrence's card.
- **Bulk skip is per-series only:** an overdue occurrence offers "Skip all earlier occurrences of this task". There is no global "skip everything overdue" — that would hide real work.
- Skipping materialises the occurrence (it's a stored exception).
- **A skipped prerequisite counts as unmet**, so dependents stay *waiting*. The dependent's card offers *Mark as clear* to dismiss the waiting state (§4.5). This matches "didn't happen" for events (§20.4).
- Reversible: *Unskip* returns it to incomplete.

### 19.5 Overdue behaviour
- A task is overdue when its Due (or Scheduled, if no Due) has passed. Overdue cards get the red date pill (§16).
- **Overdue items sit in a dedicated Overdue column**, immediately left of Today and visually separated by a rule. They do **not** mix into Today — today's column stays a picture of today's work. The stored date never changes; each card shows its real date struck through with "was 24 Aug" beneath, and the column sorts oldest-first.
- The Overdue column is present in every time-based layout mode and is scrollable independently if it grows tall.
- The action row on an overdue card offers **"Reschedule to today"**, which rewrites the **scheduled** date only (undoable) — **the deadline is the deadline** and is never moved by this action. The task then shows as scheduled today, still overdue against its Due date if that has passed. For a recurring task it rewrites only that occurrence, materialising it; the rule is untouched.
- Rationale: the graph stays honest about what was promised, while overdue work still appears where the user is looking — today.

### 19.6 Dependencies and time
- A prerequisite whose date falls **after** its dependent's produces the **warning-coloured arrow** (§4.5) — the graph's own scheduling conflict indicator.
- Completing a prerequisite does **not** shift any dependent's dates automatically; messynotes never silently reschedules. The dependent's card offers a one-click "Shift to after *Call Leighton*" when a conflict exists.

#### 19.6.1 Dependencies on a recurring task or event
- **Dependencies attach to the series, not to an occurrence.** A dependent waits on the **nearest preceding occurrence** of its prerequisite — so a task due Thursday waits on Monday's occurrence, not on the whole infinite series. When the dependent is itself recurring, each of its occurrences pairs with the nearest preceding occurrence of the prerequisite.
- **Occurrences of one series never wait on each other by default.** Next Monday's report does not wait for last Monday's filing, and a model that assumed otherwise would leave a recurring task permanently waiting after a single missed week.
- For the cases where it *is* true — a monthly reconciliation that genuinely needs last month closed — the series carries an explicit option, **"each occurrence waits for the previous"**, off by default. With it on, occurrence *N* is *waiting* until *N−1* is complete or skipped, and skipping is what unsticks a series after a missed period.

### 19.7 Calendar events
Imported events (§15) are Events like any other once imported (§20); they are positioned by their own start time and are not affected by the scheduled/due rules above — they have no scheduled/due distinction, no recurrence handling of their own beyond what the source calendar sends, and no overdue state.

---

## 20. Events

### 20.1 Why events are distinct
A **Task** is something that must be *completed*. An **Event** is something that *will occur* — a meeting, a delivery window, a flight, a shop's opening hours. The distinction matters because events aren't work: they can't be "done", they aren't overdue, and they need no effort. Tasks often exist *because of* an event, but the event is not the task.

The practical test: if it would still happen whether or not you did anything, it's an Event.

### 20.2 Properties
- **Title, notes, date, optional time.**
- **Optional duration.** How an event draws follows from what it knows, and from nothing else:

| | Renders as |
|---|---|
| No time (all-day) | A **day-wide bar** filling its column |
| Time, no duration | A **point** node at that time |
| Time and duration | A **span** across the columns it covers |

  An imported all-day event and a native one with no time are the same thing and render identically — provenance shows only in the source badge (§20.5), never in the shape.
- **Recurrence** using the same builder and the same projection/materialisation model as tasks (§19.4). Since events aren't completed, occurrences materialise only when edited or linked, and each passes into its *passed* state on its own date.
- **Links:** People, Locations, Notes (connections) and Tasks/Events (dependencies).
- **Project membership:** events can be members of a project exactly like tasks, and count toward its derived date span.
- No checkbox, no subtasks, no Due date — an event *is* its date.

### 20.3 Lifecycle
- Events are **assumed to have occurred** once their time passes. There is no completion action.
- A passed event enters a **passed** state: dimmed like a completed task, and it **stays visible in Active for the global archive delay** (default 3 days) before auto-archiving. This keeps "the delivery arrived Tuesday" on screen while it's still relevant.
- **"Didn't happen"** is available from the action row (or right-click) on a passed event. It marks the event as not-occurred (struck through, distinct colour) and **keeps its dependents *waiting*** (§20.4). Reversible.
- Recurring events archive per-occurrence; the series continues.
- **"Didn't happen" never applies to a series.** It is a statement about one occurrence that is already in the past; a future occurrence has simply not happened yet, which is not the same claim. It materialises that occurrence as an exception, exactly like a skip. After a **third consecutive** occurrence is marked didn't-happen, the card offers *End series?* — which is usually what a repeatedly cancelled recurrence actually means (§8.6).

### 20.4 Events in the dependency graph
Events participate in dependencies in **both directions**:
- **Task → Event** ("pack the van *before* the delivery window"): the task is prep for the event. Overdue-relative-to-the-event tasks get the warning arrow (§4.5) if their date falls after the event's.
- **Event → Task** ("*after* the delivery arrives, unpack it"): the event is a prerequisite. The dependent shows "waiting on *Delivery window*" and is dimmed until the event passes.
- **Automatic clearing:** an event prerequisite satisfies itself when its time passes — dependents un-dim automatically, no user action needed. This is the main practical difference from a task prerequisite.
- **Unless marked "didn't happen"**, in which case dependents stay *waiting* and the arrow turns warning-coloured. The dependent's card offers *Mark as clear*.
- **There is no bulk reschedule for the dependents of an event that didn't happen.** When an event is postponed rather than cancelled, the honest action is on the event: its card offers **"Move to a new date"**, which clears the didn't-happen mark and re-dates it, and its dependents clear themselves when that date passes — one action instead of an edit per task. When it truly is not happening, each dependent decides for itself with *Mark as clear*. Silently rewriting a set of dates because one event moved is the kind of automatic rescheduling §19.6 rules out.
- Cycle rules apply as normal across mixed Task/Event chains.

### 20.5 On the canvas
- Distinct visual class from cards: lower-profile, no checkbox, a calendar/clock glyph, and a horizontal bar rather than a card when a duration is set.
- Position on the time axis is the event's own start (with time position at hour zoom); events never move to the Overdue column (§19.5) — a past event stays where it happened.
- Imported events carry a small source badge until edited locally (§15).
- Events can be focused, mirrored across clusters, and searched like any other object.

### 20.6 Creating events
- Right-click empty canvas → *New event*; or `E` at the cursor.
- From a task's action row → *Add event this depends on* / *Add event this leads to*.
- Imported from a connected calendar (§15).
- Pasting a date-like line with no action verb offers "Event or task?" in the suggestion chip rather than defaulting to a task.

---

## 21. Known unknowns

*Resolved in the v1.0–1.1 passes: events as dependency targets, cluster definition, archive-delay scope, overdue placement, project completion, recurrence projection, waiting/clear vocabulary, connections vs projects, archived prerequisites, undo scope, time zones, and view configurability.*

*Resolved in the v1.3 pass: where an undated task in a dependency chain belongs (§19.2) — it is placed relative to its chain rather than banished to "No date", which is now reserved for items genuinely joined to nothing dated.*

*Resolved in the v1.2 pass: the force model and its acceptance criteria (§5.6); layout freezing during a drag (§4.3); the scheduling warning being computed from dates rather than screen position (§4.5, §5.1); clusters that span projects rendering split (§5.2); density expressed as viewport coverage (§5.2); project regions in Spring-only mode and the two-row header cap (§5.5); archiving a project with externally-depended-on members (§5.5, §8); preview targets withdrawing on cancel (§4.1); undo with a missing view or focus target (§12); occurrence de-materialisation (§19.4); dependencies on a recurring series, and occurrences not waiting on each other by default (§19.6.1); event render shapes (§20.2); "didn't happen" never applying to a series (§20.3); and no bulk reschedule for a cancelled event's dependents (§20.4).*

### Calibration — first measurements taken

The engine is built and the constants have a first pass against both a synthetic graph and the example vault. All four acceptance criteria hold. What follows is measured, not guessed, but it is one dataset — treat it as a starting point that now has a floor under it.

| Nodes | Iterations | Settle | Overlaps | Band spread |
|---|---|---|---|---|
| 28 | 51 | 1.8 ms | 0 | 14 px |
| 96 | 61 | 7.8 ms | 0 | 13 px |
| 225 | 69 | 12.6 ms | 0 | 12 px |
| 450 | 75 | 36.8 ms | 0 | 8 px |
| 900 | 85 | 135 ms | 0 | 3 px |

Against the 120 ms budget at 200 nodes there is roughly ten times the headroom needed, and band spread stays well under one card height (64 px) throughout.

Two findings changed the model rather than the numbers:

- **Cluster repulsion had to go.** Repelling every cluster from every other is quadratic and does not decay with distance, so it never stops nudging — 200 nodes ran out of iterations without settling. Each chain is now anchored to the band it was allocated instead: linear, stable, and it says the same thing.
- **Project containment is structural, not a force.** Bands are allocated with a project's chains adjacent, so containment comes from the ordering rather than from a force competing with the band anchor over the same nodes. This alone cut band spread at 225 nodes from 120 px to 18 px, before the anchor constant was touched.

Still genuinely open:

- **The coverage threshold.** 45 % remains untested. One useful anchor: in a 1600×900 viewport at zoom 1, 45 % coverage is about 48 cards, and the example vault's 53 nodes already exceed it — so on this data the default collapses almost immediately, which may be too eager.
- **`k_dep`, `k_conn` and damping** have only been tuned against chains that all span the same columns. A vault with long sparse chains may want different numbers.

### Genuinely still open

- **Does a project region's own area count toward coverage (§5.2)?** Counting it makes a region full of small cards collapse sooner than the same cards loose on the canvas — possibly right, since a region is itself a summary, but it means membership changes when things collapse.
- **Turning off "each occurrence waits for the previous" (§19.6.1) mid-series.** Presumably every waiting occurrence clears at once; worth confirming that isn't surprising when a long backlog un-dims in one step.

### Deferred to v2+

- **Touch**, entirely: 12 px edge bands are too small, and hover actions, lasso and drag-to-link all need alternatives. Link mode itself translates well.
- Manual position override / pin in place.
- Behavioural learning for smart defaults.
- Dictation.
- Timeline scrub (past/future canvas states) — revisit once layout is proven.
- Bulk edit beyond linking (dates, project, people, complete, delete on multi-select).
- Collaborators: People are contacts in v1; accounts, assignment, permissions and presence are a separate product decision.
- OS notifications, email digests, reminders.
- Two-way calendar sync.
- Cloud sync and multi-device.
