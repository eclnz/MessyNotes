# messynotes — Canvas Interaction Model Spec

**Version:** 1.3 draft · **Target:** Desktop (mouse + keyboard); touch deferred
**Scope:** How objects are created, linked, arranged, focused, filtered and retired on the canvas. Visual styling, data model and sync are out of scope.
**Scale target:** 100+ nodes — many small dependency chains, dozens of people and places.
**Product shape (v1):** single-user, local-first, in-app notifications only, read-only calendar import.

---

## 1. Principles

1. **Automatic layout.** The user never positions objects. Placement is computed from links, focus and view. (Manual override is parked.)
2. **Dates are worn, not occupied.** A date is something a card *says* and a state it *wears* — a pill, a colour, a count — never somewhere it *sits*. The canvas is a graph of what depends on what and who's involved; time is read off the cards and grouped in views, not encoded in geometry.
3. **Focus-driven density.** Showing everything at once is a failure state. The canvas shows a relevant neighbourhood and lets the user expand outward deliberately.
4. **Link from the object, not just the sidebar.** Linking is a first-class canvas action.
5. **Nothing is ever prevented.** Dependencies inform. A task with unmet prerequisites is **waiting** — dimmed and labelled — but always completable, always editable. The words "blocked" and "locked" do not describe any behaviour in this product.
6. **Good defaults, configurable views.** Every view ships with rule-based defaults; users tune them in a Views settings tab.

---

## 2. Object types

| Object | Canvas node? | Checkbox | Can link to | Notes |
|---|---|---|---|---|
| Task | Yes | Yes | Task, Event, Note, Person, Location | Has due, scheduled, recurrence, subtasks (§10) |
| Note | Yes | No | Task, Note, Person, Location | Same card as Task minus checkbox and date metadata |
| Person | Yes | — | Task, Note, Event | Compact pill node; may render as mirrors (§5.3) |
| Location | Yes | — | Task, Note, Event | Compact node with address; may render as mirrors |
| Event | Yes | — | Task, Event, Note, Person, Location | Something that **will happen**, not something to do (§20). Date/time, optional duration, recurrence |
| Project | Yes (region) | — | Person, Location | Visible container; nests up to 3 levels (§5.5) |

### Link types
- **Dependency** — directed, between Tasks and Events in any combination (Task→Task, Task→Event, Event→Task). Arrow. Acyclic (enforced).
- **Connection** — undirected, links an object to a **Person, Location or Note**. Plain line. A connection means "this involves that": who, where, and what to refer to. It is deliberately *not* a way to say two tasks are related — that's what projects are for.
- **Project membership** — a Task, Note or Event belongs to at most one Project (§5.5); a Person or Location may be a member of **many** (§5.5). Members are implicitly related; no line is drawn, they are arranged together instead. There is **no undirected Task↔Task link** — use a Project.

---

## 3. Creating, editing, deleting

### 3.1 From the canvas
- **Double-click empty canvas** → new blank card in Editing state at the click point (initial hint only; layout takes over). On commit it settles wherever layout puts it — near whatever you link it to, or on its own if you link it to nothing. The click point buys you somewhere to type, nothing more.
- **Right-click empty canvas** → *New task · New event · New note · New person · New location · New project*.
- **Right-click a card → "Add dependent task"** → new Task pre-linked as a dependent.

### 3.2 The Inbox
- Collapsible **Inbox** panel (left edge) for quick capture. `Enter` = Task, `Shift+Enter` = Note. **Events are never inboxed** — they are created directly on the canvas, since an event's date is a fact rather than a decision. Newly captured items start unlinked and unprojected, and stay hidden from the canvas until placed; an item moved *in* from the canvas keeps its links (below).
- **Out:** drag an item onto a card body → connection; onto a Task edge → dependency; onto a project region → membership; onto empty canvas → placed unlinked, and it settles on its own until something links to it.
- **In (two-way):** drag a canvas card onto the Inbox panel to **un-place** it. This removes project membership and hides it from the canvas; **links are kept** and shown as a small count on the Inbox row. Dependents of an inboxed task remain "waiting" on it. Confirm if the card has dependencies ("Move to Inbox? 2 tasks depend on it").
- Inbox items with links show a ↗ icon; hovering lists what they're linked to. **Dates are kept** while inboxed, so an inboxed task can still be overdue: the Inbox row shows the same red date pill as a card, and the panel header shows a count of overdue inbox items even when collapsed.
- **Sort is user-configurable** (panel header): newest first (default), oldest first, due date, or manual drag order. The choice persists.

### 3.2b What a card shows
- **Collapsed (default):** checkbox (Tasks only), title, up to two lines of notes, and a chevron opening the sidebar. Nothing else competes.
- **Expanded:** the same card grown in place to show its full notes and a meta footer — location, due pill, recurrence, people. Expansion is a per-card toggle, it re-settles the neighbours (§5.4 animates it), and it is remembered per view.
- **Editing:** the card gains a focus ring and its fields become live (§3.3).
- **Completed:** checkbox filled, everything muted, title struck.
- A **subtask count** ("3/5") sits in the meta row; the checklist itself lives in the sidebar (§10).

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
1. Select one card **or multi-select several** (`Shift+click`, or drag-lasso on empty canvas). Selection is cleared when the view changes — carrying it across views isn't worth the complexity it creates. The action row shows: **+ Dependency · + Follow-up · Link · Complete · ⋯**. The first two *create* a linked object by typing (§4.4); **Link** links things that already exist; **⋯** holds Edit, Depends on, Skip, Archive and Delete.
2. Click **Link**. Source card(s) get a pulsing outline; cursor becomes a crosshair; valid targets brighten, invalid dim. A floating **Link bar** appears at the bottom: *"Linking 2 tasks · 0 selected · [Done] [Cancel]"*.
3. Click targets to **select** them — each gets a numbered badge and a dashed preview line. Clicking again deselects. **Nothing is committed yet.**
4. The user may **pan, zoom and scroll freely** while in Link mode; it persists until explicitly ended. Typing opens a search popover to add off-canvas targets (pulled into view as **previews** until committed).
5. A **Project** is a valid target: committing assigns the source(s) to that project (moving them out of any previous one, with a note in the Link bar: "2 tasks will move from *Warehouse run*").
6. **Done / Enter** commits all source × target links in one operation (one undo step). If the batch exceeds **20 links**, a confirm shows the count first. **Esc / Cancel** discards.
   Cancelling discards everything the mode created: preview targets pulled in by search leave with it. On commit they stay on canvas as ordinary neighbours until focus moves.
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
| Task, Event or Inbox item | **Bottom edge of a Task or Event** | Dragged object becomes a **prerequisite** of the target — prerequisites sit below (§5.1) |
| Task, Event or Inbox item | **Top edge of a Task or Event** | Dragged object becomes a **dependent** of the target |
| Any object or Inbox item | **Body of any card** | **Connection** |
| Card or Inbox item | **Project region** | **Membership** (moves out of previous project) |
| Card | **Empty canvas** | Removes project membership if it had one; otherwise snaps back |
| Task or Note | **Inbox panel** | Un-places it (§3.2): leaves project, hidden from canvas, links kept. **Events cannot be inboxed** — an event has a date whether or not you're ready for it |
| Project region | anything | **Not draggable** — re-parent via the sidebar *Parent project* field |

**Feedback while dragging**
- Drag starts after 4 px of movement; the card lifts (shadow + slight scale) and its links follow as dashed lines.
- **The drop is resolved on release, not on hover.** Targets arm instantly as the pointer passes over them — highlight only, nothing commits — so the user can sweep across a crowded cluster freely and simply release over the one they want. Whatever is armed at the moment of release is what happens; no hold delay and no extra confirm step. Every drop still gets a 10 s *Undo* toast.
- Armed feedback: Task edges show a 12 px band (bottom = "before", top = "after") with a label; card bodies glow; regions get a tinted fill and their title bar reads "Add to *Warehouse run*".
- Invalid drops (cycle, self, exceeding depth, dropping a Note on an edge — Notes have no dependencies) make the target **shake and show a tooltip** ("Would create a cycle: A → B → A"). The card snaps back.
- **Dragging off a card's handle creates as well as links.** Pulling from the handle into empty canvas makes a new Task already attached — a prerequisite pulling downward, a dependent pulling upward — dropped straight into Editing. Holding `Shift` while dragging from the handle links to an existing card instead of making one.
- `Esc` mid-drag cancels. Multi-select drag applies the same rule to every dragged card; the tooltip reports the count ("3 tasks → prerequisites of *Call Leighton*").
- Dropping a Task onto a Task inside another project creates the dependency but **does not** change membership.

### 4.4 Typing a link
- Any card's action row offers **+ Dependency** and **+ Follow-up**, which drop a **"type a dependency…"** field on the canvas beside the card.
- Typing searches existing objects; `Enter` on a match links it, `Enter` on new text creates that object already linked. One field, both jobs, no mode to leave.
- This is the fastest path for the common case — one link, name already in your head — and it is the only linking method that works without the target being on screen. Link mode (§4.1) remains for many-at-once; drag (§4.3) for what's already in front of you.

### 4.5 Removing links
- Hover a line/arrow → thickens, shows ✕ at midpoint. Click to remove (undoable).
- Or remove the chip in the sidebar.
- Multi-select cards → right-click → *Unlink selected from each other*.

### 4.6 Dependency state
- Task with incomplete prerequisites: **dimmed (~60%)** + "waiting on N" label. If any prerequisite is in the Inbox, the label reads "waiting on 2 (1 in Inbox)"; clicking it offers *Place on canvas* to pull that item out of the Inbox into the current view. Still completable; completing shows an *Undo* toast.
- Arrow from a prerequisite due **after** its dependent is drawn in a **warning colour** (scheduling conflict). Hover explains.

---

## 5. Layout

### 5.1 Layout modes (per view, switchable in the canvas toolbar)
| Mode | Placement | Use |
|---|---|---|
| **Chains + Spring** (default) | Dependency chains resolve along one axis; everything else force-directed around them | Everyday; shows *what depends on what* and *who's involved* |
| **Spring only** | Pure force-directed, chains unconstrained | Exploring relationships; People/Places views |

- **There is no time axis.** Nothing about a card's position encodes its date. Where a card sits says what it is connected to and nothing else; when it is due is on the card (§19.2) and grouped in the views that care (§7).
- **A chain reads along one direction:** a prerequisite sits **below** its dependents and the arrow points **up** into them, so a chain builds from its first task upward. Satellites — people, locations, notes — attach to the side.
- **Undated objects are not special.** They sit in the graph like anything else; without a time axis there is nothing for them to be missing.
- Springs settle the rest: linked things pull together, unlinked things push apart, and a collision pass (§5.2) keeps cards from overlapping.
- Arrows carry the scheduling signal instead of the layout: an arrow from a prerequisite dated **after** its dependent is drawn in the warning colour (§4.6, §19.6).

### 5.2 Clustering (large graphs)
- **Clusters are defined by dependency chains only.** A connected set of dependency arrows — between Tasks, Events or both — is one cluster. An event that links two otherwise separate chains merges them, which is intended: it is a real dependency. Shared People/Places never merge clusters — they render as mirrors (§5.3). Projects group clusters spatially without merging them.
- Collapse triggers on **viewport density** — nodes per unit of visible screen area — not raw node count, so zooming out collapses and zooming in expands naturally. Default threshold ≈ 1 node per 12 000 px² of viewport, tunable per view. Clusters **collapse into summary cards** ("Warehouse run · 4 tasks · 2 people · next due Tue" — the date is summary text, not a position). Click to expand in place; `Shift+click` to expand all. Focus (§6) always expands the focused cluster.
- **Emphasis and collapse are separate mechanisms.** §7.1 decides what is emphasised and what is backdrop; density decides what collapses. When density forces collapse, backdrop clusters collapse before emphasised ones.
- Inside a project region, the region's own clusters collapse first; the region itself collapses only once everything in it already has (§5.5).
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
- **People and Locations** transcend projects but can also be **members**. Membership is shown in the region header as avatar/pin chips — **all of them, wrapping to extra header rows** as needed — and includes anyone who is a member of a child project. A person's sidebar lists their projects; a project's sidebar lists its people/places with "via *sub-project*" where inherited. Linking a person to a task does **not** auto-add them to the project; the header offers a one-click "Add to project" chip when a linked person isn't yet a member.
- **Creating:** right-click empty canvas → *New project*; or multi-select cards → right-click → *Group into project* (prompts for a name, region wraps them).
- **Dependencies across projects** are allowed and drawn as arrows leaving one region and entering another. They **do not** merge the projects.
- **Collapse:** a region's title bar has a chevron; collapsed, it becomes a summary card (like a cluster). Collapse state is per view. Above the cluster-collapse threshold, deepest projects collapse first.
- **Due date is derived only** — earliest and latest dates across all members (including children), shown in the header as a span. Recurring members contribute **only their materialised and current occurrences**, never their infinite projection, so the span stays finite. A project with no dated members shows **no span** — just its member count. Projects have no date field of their own; to express an intended end date, add a final milestone task with that date.
- **Completion:** a project has no checkbox and is **never auto-completed or prompted**. Projects are ongoing containers — all their current tasks being done usually means the user hasn't added the next ones yet, not that the project is finished. The header shows progress (done/total) and, when everything is done, a quiet "all clear" marker. Archiving a project is always a deliberate action (right-click → *Archive project*), which archives the region and its members. An **incomplete** member that something outside the project depends on triggers the same confirm as archiving it alone (§8.3), listing every outside dependent — the project boundary doesn't make it someone else's problem.
- **Members lay out inside a region** using the view's layout mode, and the region is measured around the result. Regions pack as blocks against one another; nothing aligns them to a shared axis, because there isn't one.

---

## 6. Focus

- **Click a card** → focus. Direct links (1 hop) arrange around it; everything else fades to a low-opacity backdrop.
- **Expand outward:** "+N more" badges on the perimeter, or `Shift+→`, bring in the next hop. **Collapse** with the "–" badge or `Shift+←`.
- **Filters win over focus.** Neighbours hidden by the current filter stay hidden; the focused card shows a muted badge "3 hidden by filter". Clicking the badge offers *Show for this focus* or *Edit filters*. The reveal is scoped to that one card and **clears as soon as focus moves elsewhere**; it never alters the view's filters. The single exception to filters winning is search, which reveals its match in place (§11).
- **A hub doesn't dump its whole neighbourhood on screen.** Past **12** neighbours in one hop the remainder arrive as a "+N more" badge on that side, opened by the same `Shift+→`. A person with forty tasks is still one click to read.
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
| **Active** | Incomplete tasks, upcoming and recently-passed events, notes; items completed or passed within the archive delay (dimmed). People and places appear only as satellites of what's shown, never on their own | Chains + Spring | Dependencies; connections on focus |
| **Upcoming** | Tasks and events in **bands** — Overdue / Today / This week / Later / **Waiting**, the last holding undated tasks waiting on something else. Bands stack down the canvas and a chain stays whole inside its band, sorted by its earliest date. Bands are grouping, not an axis: within one, position still means links | Chains + Spring | Dependencies |
| **Recent** | Created or edited in the last 7 days | Spring | Dependencies + connections |
| **People** | People as hubs, tasks around them | Spring | Connections |
| **Places** | Locations as hubs | Spring | Connections |
| **Projects** | Top-level project regions, collapsed by default | Chains + Spring | Dependencies |
| **Archive** | Completed/archived, most recent first | Chains + Spring | On focus only |

### 7.1 Smart defaults (v1: rule-based)
Rules deciding what's emphasised (full opacity) vs backdrop in Active. Any one matching is enough — they are a union, not a precedence chain, and rule 5 is simply what's left:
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
- adjust **filters**, **layout mode**, **arrow policy** and **cluster-collapse threshold**
- **hide** views they don't use and **reorder** the switcher
- assign a hotkey (`⌥1`–`⌥9`)
- **Reset to factory**

Archive delay is global (general settings), not per view. Changing one view's settings never affects another.

**In-view filter tweaks are sticky** — they persist across sessions until reset, with a "filters modified" chip beside the filter bar as a reminder and a one-click reset.

---

## 8. Completion and archive

*(Recurrence behaviour lives in §19.4 — occurrences are projected from a rule and materialise on touch. Nothing is "spawned" on completion.)*

1. **Complete** via checkbox/action row → Completed state, dimmed, stays in place. Any dependent whose **last** unmet prerequisite this was becomes *clear* and un-dims immediately; one with others still outstanding stays *waiting* and re-counts.
2. Auto-archive after the **global archive delay** (default 3 days) — archiving is a property of the object, not of the view you happen to be looking through. A per-object override is available in the sidebar. Hover hint: "Archiving in 2 days". Undo complete any time before archive. Auto-archiving is not a user action and gets no undo entry (§12) — *Restore* (§8.4) is the way back.
3. **An archived prerequisite counts as satisfied** — archiving is the end of an item's life, so dependents go *clear* and un-dim. **Unless it ended badly:** an item archived as *skipped* (§19.4.3), or an event archived as *didn't happen* (§20.3), stays **unmet** — its dependents remain *waiting* and keep their *Mark as clear* action. Archiving is the end of a life, not a retrospective claim that the thing happened. Archiving an **incomplete** item with live dependents confirms first ("2 tasks are waiting on this — archive anyway?").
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
| `\` | Toggle List mode |
| `⌘⇧T` | Instantiate template |
| `Delete` | Delete (confirms if linked) |
| `Esc` | Cancel mode / exit focus / close sidebar |
| `Shift+→` / `Shift+←` | Expand / collapse one hop |
| `Shift+1` / `Shift+2` | Fit all / fit focus |
| `⌥1`–`⌥9` | Switch view (assignable per view in settings) |
| `T` | Cycle layout mode |
| `/` | Search all objects |

Single-key shortcuts are suppressed while a field is in Editing state (§3.3) — `Esc` leaves the field first.

---

## 10. Subtasks

- A Task may hold an ordered **checklist of subtasks** (title + checkbox only — no dates, links, or subtasks of their own).
- On the canvas the card shows only a **collapsed count** ("3/5"). Clicking it **opens the subtask list in the sidebar**, not on the card — a checklist is work *inside* one object, and the canvas is for relationships *between* them. (The card does grow for its own notes and meta — §3.2b — so this is a rule about what belongs on the canvas, not about avoiding reflow.)
- The sidebar subtask list supports add, reorder (drag), check, and ⋯ → *Promote to task*. The card's count updates live.
- Subtasks do not affect the parent's completion automatically; checking the last one shows a "Complete this task?" prompt.
- **Promotion:** a subtask's ⋯ menu → *Promote to task*. It becomes a full Task, **linked as a prerequisite of its parent**, inherits the parent's project, and is removed from the checklist. Undoable as one step.
- Promoting inside a **recurring** task materialises that occurrence (§19.4) and produces a **one-off** task attached to it; the series and its other occurrences are unaffected.
- Promoting a **checked** subtask, or any subtask inside a **completed** parent, produces an already-complete task. The parent is never reopened by promotion.
- In a **recurring** task the checklist belongs to the rule: every occurrence starts with all subtasks unchecked, and checking one materialises that occurrence (§19.4).
- Guidance for users (empty-state copy): use subtasks for steps with no date and no links; use dependent tasks when a step has its own timing, people or place.

---

## 11. Search

- `/` or the toolbar field opens search. Matches titles, notes, people, locations, project names and subtask text.
- Results list as you type, ranked: exact title > title prefix > person/place name > notes body. Each row shows type, project and date.
- **Enter (or clicking a result) jumps to and focuses the top match** — the canvas pans/zooms to it and enters the standard focus state (§6). Non-matching objects go to backdrop as usual, not hidden.
- If the match is hidden by the current view's filters, it is **revealed in place** with a chip: "Shown despite your filters". The chip clears when search ends. The only exception is an **archived** result in a view that doesn't include archived (§7.2) — it has no representation there, so search switches to Archive and says so.
- `↓`/`↑` move through results, each previewing focus on the canvas.
- **`Esc` returns to the pre-search view**, filters, focus and scroll position — including undoing any view switch search made. Committing an edit on the found object ends the search; `Esc` then only exits focus.
- Search never mutates filters.

---

## 12. Undo / redo

- **One global, ordered timeline.** `⌘Z` / `⌘⇧Z`. Every mutation is one entry: create, edit, delete, link commit (a whole batch = one entry), project assignment, complete, archive, restore, promote, template instantiate.
- **Undo restores context, not just data.** An entry records the view and focus target active when the change was made; undoing switches back to both so the user sees what changed. A toast names it: "Undid: linked 3 tasks to Leighton — back in *Active*".
- **Filters are not restored.** They are the view's own configuration (§7.3), not part of the change — rewriting them would undo settings the user never touched. If the current filters hide the restored object, it is revealed in place with the chip search uses (§11).
- **Every undo navigates**, including rapid repeats — the user always sees the thing being undone. Navigation animations shorten to ~80 ms when undos arrive within 400 ms of each other so a held `⌘Z` doesn't feel like a slideshow.
- **Only user actions create entries; undo restores the whole resulting state.** Automated side effects — self-cleaning project membership (§5.5), occurrences materialising, derived dates recomputing — are never separate entries. They are part of the entry for the action that caused them, and undoing that action reverses them too.
- Undoing an edit that **materialised** an occurrence de-materialises it (§19.4): the state it acquired is what made it real, and undo takes that away.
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
  - A **URL** → creates a Note with fetched title, favicon and preview; the raw URL is kept. Offline, the Note is created from the URL alone and fills in its title and preview at the next connection (§18). If a card is focused, the Note is created and linked to it.
  - **Plain text, multi-line** → suggestion panel offering one Task per line, with detected people/dates/locations as chips to confirm (§3.4). User picks which lines to create.
  - **A file** → attaches to the focused card, or creates a Note if nothing is focused.

---

## 14. Templates

- **Creation:** right-click a project or any dependency chain → *Save as template*. Prompts for a name; stored in a Templates panel.
- A template captures: task/note/event titles and notes, subtasks, the dependency structure, project nesting, and **people and location links**. A recurring member stores its **rule**, not its projected occurrences; the rule is re-anchored to the new start date on instantiate.
- **Relative dates:** each task's dates — **scheduled and due both** — are stored as offsets from the template's anchor (the earliest dated task), so the gap between them survives. On instantiate, the user picks a start (or end) date and all dates shift together.
- **Instantiate:** from the Templates panel or `⌘⇧T`; the new chain/project appears in the current view, focused, with people and locations already linked. If a referenced person or location no longer exists, a **placeholder object** is created in its place (dashed border, "Unresolved — click to set"), keeping the structure intact. Placeholders **never hold anything up** — they carry a warning badge and appear in the project header count, nothing more.
- Templates are editable only by saving over them from an instance ("Update template from this project").

---

## 15. Calendar import

- Connect one or more calendars. Events **import once** as normal Event objects (§20) tagged with their source, and are **fully editable in messynotes** thereafter.
- **Local edits win permanently.** Editing an imported event detaches it from the source: later changes in the calendar no longer overwrite it. The card shows a small "edited locally — no longer syncing" note with an *Re-link to calendar* action that discards local changes and resumes updates.
- Unedited imported events continue to update from the source on each refresh, including cancellations. A cancelled event with **no dependents** is removed with a toast; one that something **depends on** is kept and marked *didn't happen* (§20.3) instead, so no dependent silently loses a prerequisite.
- **Recurring imported events** arrive as the occurrences the source sends, not as a rule messynotes projects (§19.7). Editing one detaches **that occurrence only**; the rest of the series keeps syncing.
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

Dates are card content and card state. None of this section places anything (§5.1).

### 19.1 The two dates

| Field | Meaning | Optional time | Recurs |
|---|---|---|---|
| **Scheduled** | When *I intend to work on it* | Yes | **Yes** — this is the recurrence field |
| **Due** | The **deadline** — when it must be finished | Yes | No, but derives from Scheduled (§19.3) |

- **Either may exist alone.** Scheduled-only = "I'll do this Monday, no hard deadline". Due-only = "must be done by the 29th, haven't decided when". Neither = undated, which the canvas treats no differently from anything else.
- Times are **optional on both** and default to none (all-day). A time on Scheduled means "start around then"; a time on Due means "deadline is that moment", used for the overdue calculation.
- Setting a Due earlier than its Scheduled is allowed but flagged: the card shows a small conflict marker ("scheduled after deadline").

### 19.2 What a card says about its dates
A card carries its dates in its meta row, in this order of prominence:
1. **Due** — the deadline, shown as a pill. Red once passed, amber for today, neutral-strong within three days (§16).
2. **Scheduled** — shown beside it as plain text ("Mon") or as the recurrence when it recurs ("weekly").
3. Neither — nothing is shown, and nothing is implied. An undated task is not late, not backlogged, and not anywhere special on the canvas.

Both dates are legible at once without a second node and without a tick, because the card has room for them and position isn't carrying the information.

### 19.3 Recurrence
- **Only Scheduled recurs.** The recurrence pattern (your existing Daily / Weekly / Monthly / Yearly builder with on/at/every) generates scheduled occurrences.
- **Due is derived by an offset** from each occurrence — e.g. "scheduled every Monday, due +2 days" gives a Wednesday deadline each week. The offset is set once on the series; a fixed non-recurring Due is not permitted on a recurring task (it would be a deadline the series outlives).
- In the sidebar this means the **Due row changes shape** once a recurrence is set: it stops being a date picker and becomes an offset ("+2 days after each Monday"). Setting a recurrence on a task that already has a fixed Due converts that Due to the equivalent offset and says so.
- The recurrence builder carries the offset field alongside **Repeat / On / At / Every**, and the working-day options below.
- An offset **longer than the interval** (weekly, due +10 days) is allowed but warned: "Deadlines will overlap — Monday's is still open when Tuesday's starts." Overlapping occurrences render side by side rather than stacked.
- **Working-day handling is part of the pattern**, not a global rule — the recurrence builder carries the options (every weekday, skip weekends, "on the last working day of the month", and an explicit "if it falls on a non-working day → skip / move earlier / move later"). No implicit skipping happens anywhere else.

### 19.4 Occurrences: projection and materialisation

A recurrence is a **rule**; occurrences are **projections of that rule**. Every occurrence is equally real as a date — what doesn't exist yet is any *state* attached to it.

- **Occurrences within the visible time range are shown and addressable** — no fixed lookahead, no ghosts. Zooming out to a year shows a year of Mondays; zooming into a week shows one. The user can complete, edit, link or add subtasks to any of them, including future ones.
- **An occurrence materialises on first touch** — it becomes a stored object only when something is done to it (completed, skipped, edited, linked, given a subtask, or rescheduled). Until then it is computed from the rule and stores nothing.
- Materialised occurrences are **exceptions** to the rule: editing one Monday's title or date doesn't affect the series. The card shows an "edited — differs from series" marker with *Reset to series*, which **de-materialises** it — the exception is what made it a stored object, so removing the exception returns it to a projection.
- Editing the **rule** re-projects all untouched occurrences and leaves materialised ones alone, warning how many will keep their overrides.
- This applies identically to recurring Tasks and recurring Events (§20.2); the only difference between them is what completion means, not how recurrence works.
- Nothing is pre-generated: what's drawn is computed from the rule for the range on screen.

#### 19.4.1 Favouring the current occurrence
- In **Active**, the **current occurrence** (the earliest incomplete one) renders at full strength; **future occurrences are dimmed** (~40 %) with a compact style. They remain clickable and completable — the dimming communicates "you probably meant this one", not a restriction.
- In **Upcoming**, all occurrences render equally; that view is about the future.
- Past occurrences follow the normal completed/skipped/archived path; past **incomplete** ones collapse into the series' single overdue card (§19.5).

#### 19.4.2 Completing out of order
- Completing a future occurrence while an earlier one is still incomplete prompts: **"Skip Monday 25 Aug?"** with *Skip* / *Leave it* / *Cancel*.
- Nothing is auto-skipped — the user always chooses.

#### 19.4.3 Skipped state
- **Skipped** is a distinct state from completed: the occurrence is struck through in a muted colour with a "skipped" label, and is excluded from completion streaks or counts.
- Available from the action row on any occurrence (`⌘⌫`), from the out-of-order prompt above, and from an overdue occurrence's card.
- **Bulk skip is per-series only:** an overdue occurrence offers "Skip all earlier occurrences of this task". There is no global "skip everything overdue" — that would hide real work.
- Skipping materialises the occurrence (it's a stored exception).
- **A skipped prerequisite counts as unmet**, so dependents stay *waiting*. The dependent's card offers *Mark as clear* to dismiss the waiting state (§4.6). This matches "didn't happen" for events (§20.4).
- Reversible: *Unskip* returns it to incomplete.

### 19.5 Overdue behaviour
- A task is overdue when its Due (or Scheduled, if no Due) has passed. Overdue cards get the red date pill (§16).
- **Overdue is a state a card wears, not a place it goes.** The card stays exactly where its links put it and turns red. Nothing moves, nothing is filed away, and the graph doesn't rearrange itself because a date passed.
- Overdue work is **counted** where it can be seen without hunting: a badge on Active and Upcoming in the view switcher (§16), a count in the Inbox header for inbox items (§3.2), and the **Overdue** band at the top of Upcoming (§7).
- The stored dates never change. The pill shows the deadline **struck through** — `24 Aug` — and that is the whole signal.
- **A recurring task shows one card**, its earliest incomplete occurrence, carrying a "+6 earlier" badge that expands in place. Thirty missed Mondays are one card until you ask for them; §19.4.3 offers to skip them in bulk.
- The action row on an overdue card offers **"Reschedule"**, which rewrites the **scheduled** date only (undoable) — **the deadline is the deadline** and is never moved by this action. A task with a deadline keeps its red pill afterwards: the deadline is still missed. A task that only ever had a scheduled date is simply planned again, no longer overdue, because intent is allowed to change and a promise isn't.
- Rationale: a passed date is information about a task, not a reason to move it away from the work it belongs to.

### 19.6 Dependencies and time
- A prerequisite whose date falls **after** its dependent's produces the **warning-coloured arrow** (§4.6) — the graph's own scheduling conflict indicator.
- Completing a prerequisite does **not** shift any dependent's dates automatically; messynotes never silently reschedules. The dependent's card offers a one-click "Shift to after *Call Leighton*" when a conflict exists.

### 19.7 Calendar events
Imported events (§15) are Events like any other once imported (§20); they are positioned by their own start time and are not affected by the scheduled/due rules above — they have no scheduled/due distinction, no recurrence handling of their own beyond what the source calendar sends, and no overdue state.

---

## 20. Events

### 20.1 Why events are distinct
A **Task** is something that must be *completed*. An **Event** is something that *will occur* — a meeting, a delivery window, a flight, a shop's opening hours. The distinction matters because events aren't work: they can't be "done", they aren't overdue, and they need no effort. Tasks often exist *because of* an event, but the event is not the task.

The practical test: if it would still happen whether or not you did anything, it's an Event.

### 20.2 Properties
- **Title, notes, date, optional time.**
- **Optional duration.** A duration is shown on the card as a range ("Wed 09:00 → Thu 12:00"); with no time axis to span, it changes what the card says rather than how wide it is.
- **Recurrence** using the same builder and the same projection/materialisation model as tasks (§19.4). Since events aren't completed, occurrences materialise only when edited or linked, and each passes into its *passed* state on its own date.
- **Links:** People, Locations, Notes (connections) and Tasks/Events (dependencies).
- **Project membership:** events can be members of a project exactly like tasks, and count toward its derived date span.
- No checkbox, no subtasks, no Due date — an event *is* its date.

### 20.3 Lifecycle
- Events are **assumed to have occurred** once their time passes — for an event with a duration, once its **end** passes. There is no completion action.
- A passed event enters a **passed** state: dimmed like a completed task, and it **stays visible in Active for the global archive delay** (default 3 days) before auto-archiving. This keeps "the delivery arrived Tuesday" on screen while it's still relevant.
- **"Didn't happen"** is available from the action row (or right-click) on a passed event. It marks the event as not-occurred (struck through, distinct colour) and **keeps its dependents *waiting*** (§20.4). Reversible.
- Recurring events archive per-occurrence; the series continues.

### 20.4 Events in the dependency graph
Events participate in dependencies in **both directions**:
- **Task → Event** ("pack the van *before* the delivery window"): the task is prep for the event. **An event is never *waiting*** — it happens whether or not the prep is done (§20.1), so it is never dimmed by an incomplete prerequisite. It carries a quiet "2 of 3 prep tasks done" marker instead, and a prep task dated after the event gets the warning arrow (§4.6).
- **Event → Task** ("*after* the delivery arrives, unpack it"): the event is a prerequisite. The dependent shows "waiting on *Delivery window*" and is dimmed until the event passes.
- **Automatic clearing:** an event prerequisite satisfies itself when its time passes — dependents un-dim automatically, no user action needed. This is the main practical difference from a task prerequisite.
- **Unless marked "didn't happen"**, in which case dependents stay *waiting* and the arrow turns warning-coloured. The dependent's card offers *Mark as clear*.
- Cycle rules apply as normal across mixed Task/Event chains.

### 20.5 On the canvas
- Distinct visual class from cards: lower-profile, no checkbox, a calendar/clock glyph, and a horizontal bar rather than a card when a duration is set.
- An event sits in the graph like any other node, placed by its links (§5.1). Its date is on the card; a passed event dims where it stands.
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

*Resolved in the 1.2 consistency pass: what the Overdue column actually holds and what "Reschedule to today" does spatially (§19.2, §19.5); that archiving never launders a skipped or didn't-happen prerequisite (§8.3); that an event is never* waiting *(§20.4); that a dependent with other prerequisites doesn't clear (§8.1); that undo restores view and focus but not filters (§12); that de-materialisation happens on undo and on* Reset to series *(§12, §19.4); that people and locations link to events and can belong to many projects (§2); how imported recurrences and cancellations behave (§15); where undated waiting tasks go in Upcoming (§7); and how emphasis and collapse divide the work (§5.2).*

*Resolved in the 1.3 pass, against the Figma file: **the time axis is gone** — placement is force-directed and dates are worn, not occupied (§1, §5.1, §19.2, §19.5); a prerequisite sits below its dependents, so the drag edge bands invert (§4.3); the card has a defined anatomy with an expanded state (§3.2b); typing is a first-class way to link (§4.4); and the action row creates as well as links (§4.1). The design's fixed-due-on-a-recurring-task was the one place the spec won: the sidebar's Due row becomes an offset (§19.3).*

*What follows is what remains open.*

### Layout
- Exact spring constants and cluster-repulsion tuning; needs prototyping with real data.
- The 12-neighbour cap before a hop paginates (§6) is a guess; a person with 14 tasks may well want all 14.
- A dependency chain that spans two sibling projects: which region hosts the arrow's midpoint, and does the chain count as one cluster or two for collapse purposes?
- Nothing aligns regions to anything now. Do they need a packing rule of their own, or is spring repulsion between blocks enough?
- Does a card expanding in place (§3.2b) fight cluster collapse (§5.2)? Expansion raises local density, which is exactly what triggers collapse.

### Projects
- Very wide headers (20+ people) push the region's content down — acceptable, or switch to a compact avatar stack above some count?

### Dragging
- Touch: edge bands at 12 px are too small; needs a different affordance.
- **Chains build upward** — prerequisites below, arrows pointing up (§5.1), taken from the Figma. Most flowcharts run the other way, and "drop below to put it before" reads oddly in §4.3. Deliberate, or worth flipping before it sets?

### Lifecycle
- Recurrence + dependency: does an occurrence wait for the *previous* occurrence's dependents to finish?
- Density threshold needs empirical tuning; 1 node / 12 000 px² is a guess.
- With dates off the canvas, the only places overdue work is visible are the red pill, the switcher badge and Upcoming's band (§19.5). Is that enough, or does something still need to put late work in front of you?

### Events
- "Didn't happen" on a recurring occurrence — does it offer to apply to the series?
- An imported all-day event with no duration vs a native point event: same visual, or distinguish?
- Should tasks linked to a "didn't happen" event be offered a bulk reschedule?

### Time model
- A recurring task shows one overdue card with a "+N earlier" badge (§19.5). Does the same collapsing belong anywhere else, or is a late series the only place occurrences pile up?
- Upcoming bands chains by earliest date (§7). A chain straddling Today and Later has to land in one band — earliest is a guess, not a principle.

### Deferred to v2+
- Manual position override / pin in place.
- Touch: hover actions, lasso and drag-to-link need alternatives; Link mode itself translates well.
- Behavioural learning for smart defaults.
- Dictation.
- Timeline scrub (past/future canvas states) — revisit once layout is proven.
- Bulk edit beyond linking (dates, project, people, complete, delete on multi-select).
- Collaborators: People are contacts in v1; accounts, assignment, permissions and presence are a separate product decision.
- OS notifications, email digests, reminders.
- Two-way calendar sync.
- Cloud sync and multi-device.
