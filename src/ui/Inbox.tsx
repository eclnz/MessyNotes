import { useState } from "react";
import { type Task, type VaultObject, isInboxed, titleOf } from "../core/objects";
import { useApp } from "../store/app";
import * as cmd from "../store/commands";

// SPEC 3.2 — quick capture at the left edge. Items land unlinked, unprojected and off
// the canvas until they are placed. Dates are kept, so an inboxed task can still be
// overdue, and the header says so even when the panel is collapsed.

type Sort = "newest" | "oldest" | "due";

export function Inbox() {
  const app = useApp();
  const [open, setOpen] = useState(true);
  const [draft, setDraft] = useState("");
  const [sort, setSort] = useState<Sort>("newest");

  const items = app.vault.objects.filter(isInboxed);
  const overdue = items.filter(
    (o) => o.type === "task" && o.due !== undefined && o.due < app.now.slice(0, 10),
  ).length;

  const sorted = [...items].sort((a, b) => {
    if (sort === "due") {
      const da = (a as Task).due ?? "9999";
      const db = (b as Task).due ?? "9999";
      return da < db ? -1 : da > db ? 1 : 0;
    }
    const order = a.created < b.created ? -1 : a.created > b.created ? 1 : 0;
    return sort === "newest" ? -order : order;
  });

  const linkCount = (id: string) =>
    app.vault.links.filter((l) =>
      l.type === "dependency" ? l.from === id || l.to === id : l.a === id || l.b === id,
    ).length;

  const capture = (type: "task" | "note") => {
    const title = draft.trim();
    if (!title) return;
    app.apply(cmd.captureToInbox(app.vault, type, title, app.now));
    setDraft("");
  };

  if (!open) {
    return (
      <button type="button" className="inbox-collapsed" onClick={() => setOpen(true)}>
        Inbox
        {items.length > 0 && <span className="n">{items.length}</span>}
        {overdue > 0 && <span className="n overdue">{overdue}</span>}
      </button>
    );
  }

  return (
    <aside className="inbox">
      <header>
        <button type="button" className="collapse" onClick={() => setOpen(false)} title="Collapse">
          Inbox
        </button>
        {overdue > 0 && <span className="n overdue">{overdue} overdue</span>}
        <select
          className="sort"
          value={sort}
          onChange={(e) => setSort(e.target.value as Sort)}
          title="Sort"
        >
          <option value="newest">newest</option>
          <option value="oldest">oldest</option>
          <option value="due">due date</option>
        </select>
      </header>

      <input
        className="capture"
        placeholder="capture a thought…"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          // SPEC 3.2 — Enter is a task, Shift+Enter is a note.
          capture(e.shiftKey ? "note" : "task");
        }}
      />

      {sorted.length === 0 ? (
        <p className="empty">
          Nothing waiting. <kbd>Enter</kbd> captures a task, <kbd>⇧Enter</kbd> a note.
        </p>
      ) : (
        <ul>
          {sorted.map((o) => (
            <Row key={o.id} object={o} links={linkCount(o.id)} now={app.now} />
          ))}
        </ul>
      )}
    </aside>
  );
}

function Row({ object, links, now }: { object: VaultObject; links: number; now: string }) {
  const app = useApp();
  const due = object.type === "task" ? object.due : undefined;
  const overdue = due !== undefined && due < now.slice(0, 10);
  return (
    <li>
      <button
        type="button"
        className="row"
        title="Place on the canvas"
        onClick={() => app.apply(cmd.placeOnCanvas(app.vault, object.id, now))}
      >
        <span className={`kind ${object.type}`} />
        <span className="text">{titleOf(object)}</span>
        {links > 0 && (
          <span className="links" title={`${links} link${links === 1 ? "" : "s"}`}>
            ↗{links}
          </span>
        )}
        {due && <span className={`when ${overdue ? "overdue" : ""}`}>{due.slice(5)}</span>}
      </button>
    </li>
  );
}
