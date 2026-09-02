import { inferKind } from "../core/infer";
import type { HistoryOp, Item, Kind, Link, Status } from "../core/model";
import type { VaultIndex } from "../store/indexer";
import type { VaultStore } from "../store/port";

// SPEC 12.1 — every mutation is a command: validated by the core, applied to the index,
// touching exactly one item file and appending one history line. The only writers.

export interface Ctx {
  index: VaultIndex;
  store: VaultStore;
  now: () => string;
}

let counter = 0;
export function newId(): string {
  counter += 1;
  const stamp = Date.now().toString(36).toUpperCase().padStart(10, "0");
  return `01K${stamp}${counter.toString(36).toUpperCase().padStart(3, "0")}`;
}

function log(ctx: Ctx, item: string, op: HistoryOp, from?: string, to?: string) {
  const entry = { t: ctx.now(), item, op, ...(from ? { from } : {}), ...(to ? { to } : {}) };
  ctx.index.history.push(entry);
  void ctx.store.history(entry);
}

export function capture(
  ctx: Ctx,
  opts: { text?: string; pos: [number, number]; project?: string; links?: Link[] },
): Item {
  const now = ctx.now();
  const text = opts.text ?? "";
  const item: Item = {
    id: newId(),
    kind: inferKind(text),
    text,
    status: inferKind(text) === "note" ? undefined : "open",
    created: now,
    modified: now,
    pos: opts.pos,
    pinned: false,
    links: opts.links ?? [],
    ...(opts.project ? { project: opts.project } : {}),
  };
  ctx.index.items.set(item.id, item);
  void ctx.store.create(item);
  log(ctx, item.id, "created");
  for (const l of item.links) log(ctx, item.id, "linked", undefined, l.to);
  ctx.index.rebuild(now);
  return item;
}

/** Tab on a selected item creates a child, indented and edge-connected (SPEC 4.1). */
export function captureChild(ctx: Ctx, parentId: string): Item | undefined {
  const parent = ctx.index.items.get(parentId);
  if (!parent) return undefined;
  const siblings = ctx.index.children(parentId).length;
  return capture(ctx, {
    pos: [parent.pos[0] + 34, parent.pos[1] + 96 + siblings * 82],
    project: parent.project,
    links: [{ type: "child-of", to: parentId, source: "gesture" }],
  });
}

/** Enter commits and creates a sibling below, aligned (SPEC 4.1). */
export function captureSibling(ctx: Ctx, fromId: string): Item | undefined {
  const from = ctx.index.items.get(fromId);
  if (!from) return undefined;
  const parentLink = from.links.find((l) => l.type === "child-of");
  return capture(ctx, {
    pos: [from.pos[0], from.pos[1] + 88],
    project: from.project,
    links: parentLink ? [{ ...parentLink }] : [],
  });
}

/** Shift+Tab promotes: the item becomes a sibling of its former parent. */
export function promote(ctx: Ctx, id: string): void {
  const item = ctx.index.items.get(id);
  const parent = ctx.index.parentOf(id);
  if (!item || !parent) return;
  const grandparent = parent.links.find((l) => l.type === "child-of");
  item.links = item.links.filter((l) => l.type !== "child-of");
  if (grandparent) item.links.push({ ...grandparent });
  item.pos = [parent.pos[0], item.pos[1]];
  touch(ctx, item, "unlinked");
}

export function editText(ctx: Ctx, id: string, text: string): void {
  const item = ctx.index.items.get(id);
  if (!item || item.text === text) return;
  // Kind is inferred from the text at capture (SPEC 2.1). An item created by clicking the
  // plane has no text yet, so the inference happens when its first words land.
  if (item.text === "") {
    item.kind = inferKind(text);
    item.status = item.kind === "note" ? undefined : "open";
  }
  item.text = text;
  // SPEC 2.5 — the previous wording is retained nowhere; history carries no payload.
  touch(ctx, item, "edited");
}

export function setKind(ctx: Ctx, id: string, kind: Kind): void {
  const item = ctx.index.items.get(id);
  if (!item) return;
  item.kind = kind;
  item.status = kind === "note" ? undefined : (item.status ?? "open");
  touch(ctx, item, "edited");
}

export function setStatus(ctx: Ctx, id: string, status: Status): void {
  const item = ctx.index.items.get(id);
  if (!item || item.kind === "note") return;
  const from = item.status;
  item.status = status;
  if (status === "done") item.resolved = ctx.now();
  else item.resolved = undefined;
  touch(
    ctx,
    item,
    status === "done" ? "resolved" : status === "parked" ? "parked" : "status_changed",
    from,
  );
}

export function setDue(ctx: Ctx, id: string, due: string | undefined): void {
  const item = ctx.index.items.get(id);
  if (!item) return;
  const from = item.due;
  item.due = due;
  touch(ctx, item, from ? "due_changed" : "due_set", from, due);
}

export function moveItem(ctx: Ctx, id: string, pos: [number, number]): void {
  const item = ctx.index.items.get(id);
  if (!item) return;
  item.pos = pos;
  ctx.index.items.set(id, { ...item });
  void ctx.store.update(item);
}

export function remove(ctx: Ctx, id: string): void {
  const item = ctx.index.items.get(id);
  if (!item) return;
  ctx.index.items.delete(id);
  void ctx.store.remove(item);
  ctx.index.rebuild(ctx.now());
}

function touch(ctx: Ctx, item: Item, op: HistoryOp, from?: string, to?: string) {
  item.modified = ctx.now();
  ctx.index.items.set(item.id, { ...item });
  void ctx.store.update(item);
  log(ctx, item.id, op, from, to);
  ctx.index.rebuild(ctx.now());
}
